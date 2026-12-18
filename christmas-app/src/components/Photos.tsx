import React, { useEffect, useRef, useState } from 'react';
import { supabase, BUCKET, errMsg, rpc } from '../lib';
import { Modal } from './UI';

type Att = { id: string; storage_path: string; file_type: string; caption: string; sort_order: number; url?: string };
type Pending = { key: string; name: string; state: 'processing' | 'uploading' | 'error'; error?: string; file: File; preview?: string };

const MAX = 5;
const MAX_BYTES = 10 * 1024 * 1024;
const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

async function signed(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 300);
  const out: Record<string, string> = {};
  (data || []).forEach((d: any) => { if (d.signedUrl) out[d.path] = d.signedUrl; });
  return out;
}

async function prepare(file: File): Promise<{ blob: Blob; type: string; ext: string }> {
  let f: Blob = file;
  let type = file.type;
  const isHeic = /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
  if (isHeic) {
    try {
      const heic2any = (await import('heic2any')).default as any;
      const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.88 });
      f = Array.isArray(out) ? out[0] : out; type = 'image/jpeg';
    } catch {
      throw new Error('이 기기에서는 HEIC 사진을 변환할 수 없어요. 사진 앱에서 JPG로 저장한 뒤 다시 올려 주세요.');
    }
  }
  if (!OK_TYPES.includes(type)) throw new Error('JPG, PNG, WebP, GIF 사진만 올릴 수 있어요.');
  if (type === 'image/gif') {
    if (f.size > MAX_BYTES) throw new Error('사진 한 장은 10MB까지 올릴 수 있어요.');
    return { blob: f, type, ext: 'gif' };
  }
  if (!isHeic && f.size > MAX_BYTES) throw new Error('사진 한 장은 10MB까지 올릴 수 있어요.');
  // 정적 이미지는 긴 변 2048px 로 줄이고 압축해요
  const bmp = await createImageBitmap(f).catch(() => null);
  if (!bmp) return { blob: f, type, ext: type.split('/')[1].replace('jpeg', 'jpg') };
  const scale = Math.min(1, 2048 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas');
  cv.width = Math.round(bmp.width * scale); cv.height = Math.round(bmp.height * scale);
  cv.getContext('2d')!.drawImage(bmp, 0, 0, cv.width, cv.height);
  const outType = type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
  const blob: Blob = await new Promise((res) => cv.toBlob((b) => res(b!), outType, 0.86));
  const finalBlob = blob && blob.type === outType ? blob : f;
  const finalType = finalBlob === f ? type : outType;
  if (finalBlob.size > MAX_BYTES) throw new Error('사진이 너무 커요. 10MB 이하로 줄여 주세요.');
  return { blob: finalBlob, type: finalType, ext: finalType === 'image/jpeg' ? 'jpg' : finalType.split('/')[1] };
}

export function PhotoManager({ parentType, parentId, ensureParent, disabled, hint, label }: {
  parentType: string; parentId: string | null; ensureParent: () => Promise<string | null>; disabled?: boolean; hint?: string; label?: React.ReactNode;
}) {
  const [items, setItems] = useState<Att[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [msg, setMsg] = useState('');
  const [over, setOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);

  const load = async (pid = parentId) => {
    if (!pid) { setItems([]); return; }
    const { data } = await supabase.from('attachments').select('id,storage_path,file_type,caption,sort_order')
      .eq('parent_type', parentType).eq('parent_id', pid).order('sort_order').order('created_at');
    const rows = (data || []) as Att[];
    const urls = await signed(rows.map((r) => r.storage_path));
    setItems(rows.map((r) => ({ ...r, url: urls[r.storage_path] })));
  };
  useEffect(() => { load(); }, [parentId]);

  const uploadOne = async (p: Pending) => {
    const setP = (patch: Partial<Pending>) => setPending((xs) => xs.map((x) => (x.key === p.key ? { ...x, ...patch } : x)));
    try {
      setP({ state: 'processing', error: undefined });
      const pid = (await ensureParent()) || parentId;
      if (!pid) throw new Error('먼저 내용을 조금 적어 주세요. 그 다음 사진을 붙일 수 있어요.');
      const prepared = await prepare(p.file);
      setP({ state: 'uploading' });
      const path = `${parentType}/${pid}/${crypto.randomUUID()}.${prepared.ext}`;
      const up = await supabase.storage.from(BUCKET).upload(path, prepared.blob, { contentType: prepared.type, upsert: false });
      if (up.error) throw up.error;
      const order = Math.max(-1, ...items.map((i) => i.sort_order)) + 1 + pending.indexOf(p);
      const ins = await supabase.from('attachments').insert({ parent_type: parentType, parent_id: pid, storage_path: path, file_type: prepared.type, file_size: prepared.blob.size, sort_order: order });
      if (ins.error) { await supabase.storage.from(BUCKET).remove([path]); throw ins.error; }
      setPending((xs) => xs.filter((x) => x.key !== p.key));
      await load(pid);
    } catch (e: any) {
      setP({ state: 'error', error: e?.message?.includes('row-level') ? '지금은 사진을 올릴 수 없어요.' : errMsg(e) });
    }
  };

  const addFiles = (files: FileList | File[]) => {
    setMsg('');
    const room = MAX - items.length - pending.length;
    const list = Array.from(files).slice(0, Math.max(0, room));
    if (files.length > room) setMsg(`사진은 최대 ${MAX}장까지 첨부할 수 있어요.`);
    const ps: Pending[] = list.map((f) => ({ key: crypto.randomUUID(), name: f.name, state: 'processing', file: f, preview: /heic|heif/i.test(f.type + f.name) ? undefined : URL.createObjectURL(f) }));
    setPending((xs) => [...xs, ...ps]);
    ps.reduce((pr, p) => pr.then(() => uploadOne(p)), Promise.resolve());
  };

  const remove = async (a: Att) => {
    await supabase.storage.from(BUCKET).remove([a.storage_path]);
    await supabase.from('attachments').delete().eq('id', a.id);
    load();
  };
  const move = async (i: number, dir: -1 | 1) => {
    const j = i + dir; if (j < 0 || j >= items.length) return;
    const a = items[i], b = items[j];
    setItems((xs) => { const c = [...xs]; c[i] = b; c[j] = a; return c; });
    await supabase.from('attachments').update({ sort_order: j }).eq('id', a.id);
    await supabase.from('attachments').update({ sort_order: i }).eq('id', b.id);
  };
  const caption = async (a: Att, text: string) => { await supabase.from('attachments').update({ caption: text.slice(0, 100) }).eq('id', a.id); };

  return (
    <div className="field">
      <div className="label">{label ?? <>사진 첨부 <span className="muted">(선택 · 최대 5장, 장당 10MB)</span></>}</div>
      {hint && <div className="hint">어울리는 사진: {hint}</div>}
      <div
        className={`dropzone ${over ? 'over' : ''} ${disabled ? 'disabled' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!disabled) addFiles(e.dataTransfer.files); }}
      >
        <div className="thumbs">
          {items.map((a, i) => (
            <figure key={a.id} className="thumb">
              {a.url ? <img src={a.url} alt={a.caption || `첨부 사진 ${i + 1}`} /> : <div className="thumb-ph">사진</div>}
              {!disabled && (
                <div className="thumb-tools">
                  <button type="button" onClick={() => move(i, -1)} aria-label="앞으로" disabled={i === 0}>‹</button>
                  <button type="button" onClick={() => move(i, 1)} aria-label="뒤로" disabled={i === items.length - 1}>›</button>
                  <button type="button" onClick={() => remove(a)} aria-label="사진 삭제">삭제</button>
                </div>
              )}
              <input className="cap" defaultValue={a.caption} placeholder="짧은 캡션" maxLength={100} disabled={disabled} onBlur={(e) => caption(a, e.target.value)} aria-label="사진 캡션" />
            </figure>
          ))}
          {pending.map((p) => (
            <figure key={p.key} className={`thumb pending ${p.state}`}>
              {p.preview ? <img src={p.preview} alt="" /> : <div className="thumb-ph">{p.name}</div>}
              <div className="thumb-state">
                {p.state === 'processing' && '사진 준비 중…'}
                {p.state === 'uploading' && '올리는 중…'}
                {p.state === 'error' && (<>
                  <span>{p.error}</span>
                  <span className="row">
                    <button type="button" onClick={() => uploadOne(p)}>다시 시도</button>
                    <button type="button" onClick={() => setPending((xs) => xs.filter((x) => x.key !== p.key))}>빼기</button>
                  </span>
                </>)}
              </div>
            </figure>
          ))}
        </div>
        {!disabled && items.length + pending.length < MAX && (
          <div className="row gap">
            <button type="button" className="btn ghost sm" onClick={() => fileRef.current?.click()}>사진 고르기</button>
            <button type="button" className="btn ghost sm" onClick={() => camRef.current?.click()}>카메라로 찍기</button>
            <span className="muted small">또는 여기로 끌어다 놓기</span>
          </div>
        )}
        <input ref={fileRef} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(e) => { e.target.files && addFiles(e.target.files); e.target.value = ''; }} />
        <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { e.target.files && addFiles(e.target.files); e.target.value = ''; }} />
      </div>
      {msg && <div className="hint warn">{msg}</div>}
    </div>
  );
}

export function PhotoGallery({ parentType, parentId, sample }: { parentType: string; parentId: string | null; sample?: string[] }) {
  const [items, setItems] = useState<Att[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => {
    if (sample) { setItems(sample.map((u, i) => ({ id: String(i), storage_path: '', file_type: '', caption: '', sort_order: i, url: u }))); return; }
    if (!parentId) return;
    (async () => {
      try {
        const rows = (await rpc<Att[]>('attachments_for', { p_type: parentType, p_id: parentId })) || [];
        const urls = await signed(rows.map((r) => r.storage_path));
        setItems(rows.map((r) => ({ ...r, url: urls[r.storage_path] })));
      } catch { setItems([]); }
    })();
  }, [parentType, parentId]);
  if (!items.length) return null;
  return (
    <>
      <div className="gallery">
        {items.map((a, i) => (
          <button key={a.id} className="gal-item" onClick={() => setOpen(i)} aria-label={`사진 ${i + 1} 크게 보기`}>
            {a.url && <img src={a.url} alt={a.caption || ''} crossOrigin="anonymous" />}
            {a.caption && <span className="gal-cap hand">{a.caption}</span>}
          </button>
        ))}
      </div>
      <Modal open={open !== null} onClose={() => setOpen(null)} label="사진 크게 보기" wide>
        {open !== null && items[open] && (
          <div className="lightbox">
            <img src={items[open].url} alt={items[open].caption || ''} />
            {items[open].caption && <p className="hand big">{items[open].caption}</p>}
            {items.length > 1 && (
              <div className="row gap center">
                <button className="btn ghost sm" onClick={() => setOpen((open + items.length - 1) % items.length)}>이전</button>
                <button className="btn ghost sm" onClick={() => setOpen((open + 1) % items.length)}>다음</button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}

// 콘텐츠를 지우기 전에 연결된 사진 파일을 먼저 지워요
export async function deleteAttachmentsOf(parentType: string, parentId: string) {
  const { data } = await supabase.from('attachments').select('storage_path').eq('parent_type', parentType).eq('parent_id', parentId);
  const paths = (data || []).map((d: any) => d.storage_path);
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
}
