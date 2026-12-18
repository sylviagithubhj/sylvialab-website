import React, { useEffect, useRef, useState } from 'react';
import { supabase, rpc, ALBUM_CATS, useEvent, errMsg, openDay } from '../lib';
import { Page, Loading, Modal, Toggle, Choice, Sealed } from '../components/UI';
import { PhotoManager, PhotoGallery, deleteAttachmentsOf } from '../components/Photos';
import { useMates } from './Letters';

type Wall = { id: string; category: string | null; title: string | null; story: string | null; taken_on: string | null; author_name: string | null; tags: string[]; photo_count: number; wall_x: number | null; wall_tilt: number | null; is_mine: boolean; created_at: string };
type Mine = { id: string; category: string; title: string; story: string; taken_on: string | null; anonymous: boolean };

function Thumb({ id }: { id: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    rpc<any[]>('attachments_for', { p_type: 'album', p_id: id }).then(async (rows) => {
      if (!rows?.length) return;
      const { data } = await supabase.storage.from('attachments').createSignedUrl(rows[0].storage_path, 300);
      if (data?.signedUrl) setUrl(data.signedUrl);
    }).catch(() => {});
  }, [id]);
  return url ? <img src={url} alt="" /> : <div className="pol-ph" />;
}

export default function Album() {
  const { revealed } = useEvent();
  const mates = useMates();
  const [wall, setWall] = useState<Wall[] | null>(null);
  const [mine, setMine] = useState<Mine[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [editing, setEditing] = useState<Partial<Mine> | null>(null);
  const [view, setView] = useState<Wall | null>(null);
  const [flipped, setFlipped] = useState(false);
  const seen = useRef<Set<string>>(new Set());
  const [fresh, setFresh] = useState<Set<string>>(new Set());

  const load = async () => {
    try {
      const w = (await rpc<Wall[]>('album_wall')) || [];
      const nw = new Set(w.filter((x) => seen.current.size && !seen.current.has(x.id)).map((x) => x.id));
      w.forEach((x) => seen.current.add(x.id));
      if (nw.size) { setFresh(nw); setTimeout(() => setFresh(new Set()), 2500); }
      setWall(w);
    } catch { setWall([]); }
    const { data } = await supabase.from('album_posts').select('id,category,title,story,taken_on,anonymous').order('created_at');
    setMine((data || []) as Mine[]);
    rpc<any[]>('my_tag_requests').then((d) => setRequests(d || [])).catch(() => {});
  };
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [revealed]);
  useEffect(() => {
    if (!revealed || !wall) return;
    const t = setTimeout(() => setFlipped(true), 400);
    return () => clearTimeout(t);
  }, [revealed, wall?.length]);

  const answer = async (post: string, ok: boolean) => { await rpc('answer_tag', { p_post: post, p_ok: ok }); load(); };
  const pending = requests.filter((r) => r.approved === null);

  return (
    <Page title="The Moments We Shared" sub="우리가 함께한 순간들, 잊지 않도록." eyebrow="OUR CHRISTMAS ALBUM">
      {!revealed && (
        <div className="row gap wrap">
          <button className="btn primary" onClick={() => setEditing({ category: 'first_meet', title: '', story: '', taken_on: null, anonymous: false })}>우리의 추억 추가하기</button>
          <span className="muted small">사진 한 장과 짧은 이야기를 남겨 주세요. 공개일 전까지는 폴라로이드 뒷면만 보여요.</span>
        </div>
      )}
      {pending.length > 0 && (
        <div className="paper card-pad">
          <b>사진 속에 나를 태그한 추억이 있어요</b>
          {pending.map((r) => (
            <div key={r.post_id} className="row gap wrap tagreq">
              <span>“{r.title}” {r.author_name ? `· ${r.author_name}` : ''}</span>
              <button className="btn primary sm" onClick={() => answer(r.post_id, true)}>내 이름 표시 동의</button>
              <button className="btn ghost sm" onClick={() => answer(r.post_id, false)}>표시하지 않기</button>
            </div>
          ))}
        </div>
      )}
      {mine.length > 0 && !revealed && (
        <div className="mine-row">
          <span className="label light">내가 올린 추억</span>
          {mine.map((m) => <button key={m.id} className="chip" onClick={() => setEditing(m)}>{m.title}</button>)}
        </div>
      )}
      {!wall ? <Loading /> : wall.length === 0 ? <p className="muted">아직 걸린 추억이 없어요. 첫 번째 폴라로이드를 걸어 주세요.</p> : (
        <div className="wall">
          <div className="string" aria-hidden="true" />
          {wall.map((p, i) => {
            const tilt = p.wall_tilt ?? ((i * 7) % 11) - 5;
            const showFront = revealed && flipped;
            return (
              <button key={p.id} className={`polaroid ${showFront ? 'flipped' : ''} ${fresh.has(p.id) ? 'hang' : ''}`} style={{ ['--tilt' as any]: `${tilt}deg`, transitionDelay: `${(i % 12) * 0.12}s` }}
                onClick={() => (revealed ? setView(p) : undefined)} aria-label={revealed ? `${p.title} 추억 보기` : '봉인된 추억'}>
                <span className="tape" aria-hidden="true" />
                <span className="pol-inner">
                  <span className="pol-back"><span className="serif">{openDay()}</span>{p.is_mine && <span className="tiny">내가 남긴 추억</span>}</span>
                  <span className="pol-front">
                    {revealed && (p.photo_count ? <Thumb id={p.id} /> : <div className="pol-ph" />)}
                    <span className="pol-cap hand">{p.title}</span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
      <Modal open={!!view} onClose={() => setView(null)} label="추억 보기" wide>
        {view && (
          <div className="album-view">
            <div className="eyebrow dark">{ALBUM_CATS[view.category || 'free']}</div>
            <h3 className="hand big">{view.title}</h3>
            <PhotoGallery parentType="album" parentId={view.id} />
            <p className="letter-body">{view.story}</p>
            <p className="muted small">
              {view.taken_on ? `${view.taken_on} · ` : ''}{view.author_name ? `${view.author_name}님이 남긴 추억` : '12기의 어느 동료가 남긴 추억'}
              {view.tags?.length ? ` · 함께한 사람: ${view.tags.join(', ')}` : ''}
            </p>
            <ReportLink id={view.id} />
          </div>
        )}
      </Modal>
      <Modal open={!!editing} onClose={() => { setEditing(null); load(); }} label="추억 추가하기" wide>
        {editing && <AlbumEditor init={editing} mates={mates} onDone={() => { setEditing(null); load(); }} />}
      </Modal>
    </Page>
  );
}

function ReportLink({ id }: { id: string }) {
  const [done, setDone] = useState('');
  return done ? <p className="small">{done}</p> : (
    <button className="link small" onClick={async () => {
      if (!confirm('이 추억을 신고할까요? 선생님이 확인 후 가려 둘게요.')) return;
      const { error } = await supabase.from('reports').insert({ target_type: 'album', target_id: id });
      setDone(error ? errMsg(error) : '신고가 접수되었어요.');
    }}>신고하기</button>
  );
}

function AlbumEditor({ init, mates, onDone }: { init: Partial<Mine>; mates: { id: string; name: string }[]; onDone: () => void }) {
  const [f, setF] = useState({ category: init.category || 'first_meet', title: init.title || '', story: init.story || '', taken_on: init.taken_on || '', anonymous: !!init.anonymous });
  const [id, setId] = useState<string | null>(init.id || null);
  const idRef = useRef<string | null>(init.id || null);
  const fRef = useRef<any>(null);
  const creating = useRef<Promise<string | null> | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // 고치기로 열었을 때만 저장된 태그를 불러와요 (새 추억에서 사진을 먼저 올려도 고른 태그가 지워지지 않게)
  useEffect(() => {
    if (!init.id) return;
    supabase.from('album_tags').select('tagged_rid').eq('post_id', init.id).then(({ data }) => setTags((data || []).map((d: any) => d.tagged_rid)));
  }, []);

  fRef.current = f;
  const persist = async (): Promise<string | null> => {
    const cur = fRef.current;
    if (!cur.title.trim()) { setErr('사진 제목을 적어 주세요.'); return null; }
    const payload = { ...cur, taken_on: cur.taken_on || null };
    if (idRef.current) {
      const { error } = await supabase.from('album_posts').update(payload).eq('id', idRef.current);
      if (error) { setErr(errMsg(error)); return null; }
      return idRef.current;
    }
    if (creating.current) return creating.current;
    creating.current = (async () => {
      const { data, error } = await supabase.from('album_posts').insert({ ...payload, wall_x: Math.random(), wall_tilt: Math.round((Math.random() * 12 - 6) * 10) / 10 }).select('id').single();
      if (error) { setErr(errMsg(error)); return null; }
      idRef.current = (data as any).id; setId((data as any).id); return (data as any).id;
    })();
    const r = await creating.current; creating.current = null; return r;
  };
  const syncTags = async (pid: string) => {
    const { data } = await supabase.from('album_tags').select('tagged_rid').eq('post_id', pid);
    const cur = new Set((data || []).map((d: any) => d.tagged_rid));
    const add = tags.filter((t) => !cur.has(t)).map((t) => ({ post_id: pid, tagged_rid: t }));
    const del = [...cur].filter((t) => !tags.includes(t as string));
    if (add.length) await supabase.from('album_tags').insert(add);
    if (del.length) await supabase.from('album_tags').delete().eq('post_id', pid).in('tagged_rid', del);
  };
  const submit = async () => {
    setBusy(true); setErr('');
    const pid = await persist();
    if (pid) { await syncTags(pid); onDone(); }
    setBusy(false);
  };
  const remove = async () => {
    if (!id || !confirm('이 추억을 지울까요? 사진도 함께 지워져요.')) return;
    await deleteAttachmentsOf('album', id);
    await supabase.from('album_posts').delete().eq('id', id);
    onDone();
  };
  return (
    <div className="stack">
      <h3 className="serif">{init.id ? '추억 고치기' : '우리의 추억 추가하기'}</h3>
      <Choice label="사진 카테고리" value={f.category} options={Object.entries(ALBUM_CATS) as any} onChange={(v) => setF({ ...f, category: v })} />
      <label className="field"><span className="label">사진 제목</span><input maxLength={60} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="예: 첫 팀 프로젝트 마감 날" /></label>
      <label className="field"><span className="label">짧은 이야기 <span className="muted">({f.story.length}/300)</span></span><textarea rows={4} maxLength={300} value={f.story} onChange={(e) => setF({ ...f, story: e.target.value })} /></label>
      <label className="field"><span className="label">사진을 찍은 날짜 <span className="muted">(선택)</span></span><input type="date" value={f.taken_on} onChange={(e) => setF({ ...f, taken_on: e.target.value })} /></label>
      <Toggle checked={f.anonymous} onChange={(v) => setF({ ...f, anonymous: v })} label="익명으로 남기기" />
      <div className="field">
        <span className="label">사진 속 동료 태그 <span className="muted">(선택 · 동료가 동의해야 이름이 보여요)</span></span>
        <div className="chips">
          {mates.map((m) => {
            const on = tags.includes(m.id);
            return <button key={m.id} type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => setTags(on ? tags.filter((t) => t !== m.id) : [...tags, m.id])}>{m.name}</button>;
          })}
        </div>
      </div>
      <PhotoManager parentType="album" parentId={id} ensureParent={persist} />
      {err && <div className="alert">{err}</div>}
      <div className="row gap">
        <button className="btn primary" disabled={busy} onClick={submit}>{init.id ? '저장하기' : '벽에 걸기'}</button>
        {id && <button className="btn ghost" onClick={remove}>지우기</button>}
      </div>
    </div>
  );
}
