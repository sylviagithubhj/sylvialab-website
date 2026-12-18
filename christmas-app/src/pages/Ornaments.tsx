import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { openDay, supabase, KINDS, kindOf, SHAPES, COLORS, FINISHES, PATTERNS, EMOJIS, useEvent, errMsg, Kind } from '../lib';
import Ornament from '../components/Ornament';
import Tree from '../components/Tree';
import { Page, Choice, Toggle, SaveState, Loading } from '../components/UI';
import { PhotoManager, PhotoGallery, deleteAttachmentsOf } from '../components/Photos';
import { useLiveTree } from './Village';

type Row = { id: string; kind: Kind; content: string; shape: string; color: string; finish: string; pattern: string; emoji: string; anonymous: boolean; show_name_before: boolean; visibility: 'public' | 'private'; status: 'draft' | 'done'; pos_x: number | null; pos_y: number | null; hidden?: boolean };

export function OrnamentList() {
  const [mine, setMine] = useState<Row[] | null>(null);
  useEffect(() => { supabase.from('ornaments').select('*').then(({ data }) => setMine((data || []) as Row[])); }, []);
  const st = (k: string) => mine?.find((m) => m.kind === k);
  const card = (k: (typeof KINDS)[number]) => {
    const r = st(k.id);
    return (
      <Link key={k.id} to={`/ornaments/${k.id}`} className="kind-card">
        <Ornament d={r || { shape: k.shape, color: k.color, finish: 'glass', pattern: 'simple' }} size={54} />
        <div>
          <div className="kind-title">{k.title}{k.id === 'wish' && <span className="req">필수</span>}</div>
          <div className="kind-q">{k.q}</div>
          <div className={`kind-st ${r?.status || 'none'}`}>{r?.status === 'done' ? (r.visibility === 'private' ? '작성 완료 · 나만 보기' : '트리에 달렸어요') : r ? '작성 중' : '아직 비어 있어요'}</div>
        </div>
      </Link>
    );
  };
  return (
    <Page title="나만의 크리스마스 오너먼트" sub={`모든 오너먼트는 ${openDay()}까지 내용이 봉인돼요. 지금은 장식만 트리에 반짝여요.`} eyebrow="MY ORNAMENTS">
      {!mine ? <Loading /> : (
        <>
          <div className="kind-grid">{KINDS.filter((k) => k.core).map(card)}</div>
          <h2 className="h2">가볍게 하나 더</h2>
          <p className="muted">너무 진지하지 않아도 괜찮아요. 떠오르는 것만 골라서 남겨 주세요.</p>
          <div className="kind-grid">{KINDS.filter((k) => !k.core).map(card)}</div>
        </>
      )}
    </Page>
  );
}

export function OrnamentEditor() {
  const { kind } = useParams();
  const k = kindOf(kind || 'wish');
  const nav = useNavigate();
  const { revealed } = useEvent();
  const { rows: decor } = useLiveTree();
  const [row, setRow] = useState<Row | null>(null);
  const [form, setForm] = useState<Omit<Row, 'id' | 'kind' | 'status'>>({ content: '', shape: k.shape, color: k.color, finish: 'glass', pattern: 'simple', emoji: '', anonymous: false, show_name_before: false, visibility: 'public', pos_x: null, pos_y: null });
  const [loaded, setLoaded] = useState(false);
  const [save, setSave] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [err, setErr] = useState('');
  const [flying, setFlying] = useState(false);
  const dirty = useRef(false);
  const creating = useRef<Promise<string | null> | null>(null);
  const rowId = useRef<string | null>(null);

  useEffect(() => {
    supabase.from('ornaments').select('*').eq('kind', k.id).maybeSingle().then(({ data }) => {
      if (data) { setRow(data as Row); rowId.current = (data as any).id; const d: any = data; setForm({ content: d.content, shape: d.shape, color: d.color, finish: d.finish, pattern: d.pattern, emoji: d.emoji, anonymous: d.anonymous, show_name_before: d.show_name_before, visibility: d.visibility, pos_x: d.pos_x, pos_y: d.pos_y }); }
      setLoaded(true);
    });
  }, [k.id]);

  const set = (patch: Partial<typeof form>) => { dirty.current = true; setForm((f) => ({ ...f, ...patch })); };

  const ensureRow = async (): Promise<string | null> => {
    if (rowId.current) return rowId.current;
    if (creating.current) return creating.current;
    creating.current = (async () => {
      const { data, error } = await supabase.from('ornaments').insert({ kind: k.id, ...form, status: 'draft' }).select().single();
      if (error) { setErr(errMsg(error)); return null; }
      rowId.current = (data as Row).id; setRow(data as Row); return (data as Row).id;
    })();
    const id = await creating.current; creating.current = null; return id;
  };

  // 작성 중 자동 저장
  useEffect(() => {
    if (!loaded || revealed || !dirty.current) return;
    const t = setTimeout(async () => {
      if (!row && !form.content.trim()) return;
      setSave('saving');
      try {
        const id = await ensureRow();
        if (!id) throw new Error();
        const { error } = await supabase.from('ornaments').update(form).eq('id', id);
        if (error) throw error;
        dirty.current = false; setSave('saved');
      } catch { setSave('error'); }
    }, 900);
    return () => clearTimeout(t);
  }, [form, loaded]);

  const hang = async () => {
    setErr('');
    if (!form.content.trim()) { setErr('내용을 한 줄이라도 적어 주세요.'); return; }
    const id = await ensureRow(); if (!id) return;
    const { error } = await supabase.from('ornaments').update({ ...form, status: 'done' }).eq('id', id);
    if (error) { setErr(errMsg(error)); return; }
    dirty.current = false;
    setRow((r) => (r ? { ...r, status: 'done' } : r));
    if (form.visibility === 'private') { nav('/ornaments'); return; }
    setFlying(true);
    setTimeout(() => nav('/'), 1700);
  };

  const remove = async () => {
    if (!row || !confirm('이 오너먼트를 지울까요? 첨부한 사진도 함께 지워져요.')) return;
    await deleteAttachmentsOf('ornament', row.id);
    const { error } = await supabase.from('ornaments').delete().eq('id', row.id);
    if (error) setErr(errMsg(error)); else nav('/ornaments');
  };

  if (!loaded) return <Page title={k.title}><Loading /></Page>;
  const locked = revealed;
  const others = decor.filter((d) => d.ornament_id !== row?.id).map((d) => ({ id: d.ornament_id, shape: d.shape, color: d.color, finish: d.finish, pattern: d.pattern, emoji: d.emoji, pos_x: d.pos_x, pos_y: d.pos_y, dim: true }));
  const preview = { id: row?.id || 'preview-' + k.id, ...form, mine: true };

  return (
    <Page title={k.title} sub={k.q} eyebrow={k.core ? 'ORNAMENT' : 'JUST FOR FUN'}>
      {locked ? (
        <div className="paper card-pad">
          <p className="muted small">공개일이 되어 타임캡슐이 닫혔어요. 이제는 수정할 수 없어요.</p>
          <p className="letter-body">{form.content || '작성한 내용이 없어요.'}</p>
          {row && <PhotoGallery parentType="ornament" parentId={row.id} />}
        </div>
      ) : (
        <div className="editor-grid">
          <div className="paper card-pad stack">
            <label className="field">
              <span className="label">나의 마음 <span className="muted">({form.content.length}/300)</span></span>
              <textarea rows={5} maxLength={300} value={form.content} onChange={(e) => set({ content: e.target.value })} placeholder={`예시: ${k.ex}`} />
            </label>
            <Choice label="모양" value={form.shape} options={SHAPES as any} onChange={(v) => set({ shape: v })} />
            <Choice label="색상" value={form.color} options={Object.entries(COLORS).map(([v, c]) => [v, c.label]) as any} onChange={(v) => set({ color: v })}
              render={(v, l) => <><span className="swatch" style={{ background: COLORS[v].base }} />{l}</>} />
            <Choice label="표면" value={form.finish} options={FINISHES as any} onChange={(v) => set({ finish: v })} />
            <Choice label="장식 패턴" value={form.pattern} options={PATTERNS as any} onChange={(v) => set({ pattern: v })} />
            <Choice label="작은 이모지" value={form.emoji} options={EMOJIS.map((e) => [e, e || '없음']) as any} onChange={(v) => set({ emoji: v })} />
            <Toggle checked={form.anonymous} onChange={(v) => set({ anonymous: v, show_name_before: v ? false : form.show_name_before })} label="익명으로 남기기" hint="공개일에 “12기의 어느 동료로부터”로 보여요." />
            {!form.anonymous && <Toggle checked={form.show_name_before} onChange={(v) => set({ show_name_before: v })} label="공개 전에도 트리에 내 이름 보이기" hint="내용은 여전히 봉인돼요." />}
            <Choice label={`${openDay()}에`} value={form.visibility} options={[['public', '모두에게 공개'], ['private', '나만 보기']]} onChange={(v) => set({ visibility: v as any })} />
            {form.visibility === 'private' && <p className="hint">나만 보기 오너먼트는 공동 트리에 달리지 않아요.</p>}
            <PhotoManager parentType="ornament" parentId={row?.id || null} ensureParent={ensureRow} hint={k.photoHint} />
          </div>
          <div className="stack">
            <div className="preview-box">
              <div className="label light">미리보기</div>
              <div className="preview-orn"><Ornament d={form} size={150} /></div>
            </div>
            {form.visibility === 'public' && (
              <div className="preview-box">
                <div className="label light">트리 위치 <span className="muted">— 트리를 누르거나 끌어서 옮겨요</span></div>
                <Tree items={[...others, preview]} ornamentSize={30} placing={{ onPlace: (x, y) => set({ pos_x: x, pos_y: y }) }} />
                <button className="btn ghost sm" onClick={() => set({ pos_x: null, pos_y: null })}>자동으로 배치하기</button>
              </div>
            )}
            <div className="row gap wrap">
              <button className="btn primary" onClick={hang}>{row?.status === 'done' ? '변경 내용 저장하기' : form.visibility === 'public' ? '트리에 달기' : '저장하기'}</button>
              {row && <button className="btn ghost" onClick={remove}>지우기</button>}
              <SaveState state={save} />
            </div>
            {err && <div className="alert" role="alert">{err}</div>}
            <p className="muted small">공개일 전까지는 언제든 고치거나 지울 수 있어요.</p>
          </div>
        </div>
      )}
      {flying && (
        <div className="fly-layer" aria-live="polite">
          <div className="fly-orn"><Ornament d={form} size={120} /></div>
          <p className="fly-text">트리에 오너먼트를 달고 있어요…</p>
        </div>
      )}
    </Page>
  );
}
