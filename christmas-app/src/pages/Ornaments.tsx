import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { openDay, supabase, KINDS, kindOf, SHAPES, COLORS, FINISHES, PATTERNS, EMOJIS, useEvent, errMsg, Kind } from '../lib';
import Ornament from '../components/Ornament';
import Tree from '../components/Tree';
import { Page, Choice, Toggle, SaveState, Loading } from '../components/UI';
import { PhotoManager, PhotoGallery, deleteAttachmentsOf } from '../components/Photos';
import { useLiveTree } from './Village';

type Row = { id: string; kind: Kind; content: string; shape: string; color: string; finish: string; pattern: string; emoji: string; anonymous: boolean; show_name_before: boolean; visibility: 'public' | 'private'; status: 'draft' | 'done'; pos_x: number | null; pos_y: number | null; hidden?: boolean };

// 미리 꾸며 둔 오너먼트 8가지 (모양·색·표면·패턴을 한 번에)
const PRESETS = [
  { name: '빨간 유리 볼', shape: 'round', color: 'red', finish: 'glass', pattern: 'simple' },
  { name: '반짝이는 금별', shape: 'star', color: 'gold', finish: 'glitter', pattern: 'simple' },
  { name: '핑크 하트', shape: 'heart', color: 'pink', finish: 'velvet', pattern: 'dot' },
  { name: '파란 눈송이', shape: 'snowflake', color: 'blue', finish: 'glitter', pattern: 'snow' },
  { name: '은색 종', shape: 'bell', color: 'silver', finish: 'glass', pattern: 'simple' },
  { name: '선물 상자', shape: 'gift', color: 'red', finish: 'matte', pattern: 'check' },
  { name: '골드 리본', shape: 'ribbon', color: 'gold', finish: 'glass', pattern: 'stripe' },
  { name: '진저브레드', shape: 'gingerbread', color: 'ivory', finish: 'matte', pattern: 'dot' },
];

const presetFor = (shape: string) => { const p = PRESETS.find((x) => x.shape === shape) || PRESETS[0]; return { shape: p.shape, color: p.color, finish: p.finish, pattern: p.pattern }; };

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
          <div className={`kind-st ${r?.status || 'none'}`}>{r?.status === 'done' ? (r.visibility === 'private' ? '🔒 나만 보기로 저장됨' : `👥 트리에 달림 · ${openDay()}에 모두 공개`) : r ? '작성 중' : '아직 비어 있어요'}</div>
        </div>
      </Link>
    );
  };
  return (
    <Page title="나만의 크리스마스 오너먼트" sub={`여기 쓴 마음은 ${openDay()}에 12기 모두가 함께 열어 봐요. 그전까지는 내용 없이 장식만 트리에 반짝여요. 나만 보고 싶으면 “나만 보기”를 켜면 돼요.`} eyebrow="MY ORNAMENTS">
      {!mine ? <Loading /> : (
        <>
          <div className="kind-grid">{KINDS.filter((k) => k.core).map(card)}</div>
          <details className="more dark">
            <summary>가볍게 하나 더 <span className="muted">(선택 · 밈, 명대사, 플레이리스트…)</span></summary>
            <div className="kind-grid">{KINDS.filter((k) => !k.core).map(card)}</div>
          </details>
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
  const [form, setForm] = useState<Omit<Row, 'id' | 'kind' | 'status'>>({ content: '', ...presetFor(k.shape), emoji: '', anonymous: false, show_name_before: false, visibility: 'public', pos_x: null, pos_y: null });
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
              <span className="label">1. 나의 마음 <span className="muted">({form.content.length}/300)</span></span>
              <textarea rows={4} maxLength={300} value={form.content} onChange={(e) => set({ content: e.target.value })} placeholder={`예시: ${k.ex}`} />
            </label>
            <div className="field">
              <span className="label">2. 오너먼트 고르기</span>
              <div className="preset-grid" role="radiogroup" aria-label="오너먼트 고르기">
                {PRESETS.map((p) => {
                  const on = p.shape === form.shape && p.color === form.color && p.finish === form.finish && p.pattern === form.pattern;
                  return (
                    <button key={p.name} type="button" role="radio" aria-checked={on} className={`preset ${on ? 'on' : ''}`} onClick={() => set({ shape: p.shape, color: p.color, finish: p.finish, pattern: p.pattern })}>
                      <Ornament d={p} size={58} title={p.name} />
                      <span>{p.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="field">
              <span className="label">3. 누가 볼까요?</span>
              <div className="who-grid" role="radiogroup" aria-label="누가 볼까요">
                <button type="button" role="radio" aria-checked={form.visibility === 'public'} className={`who-opt ${form.visibility === 'public' ? 'on' : ''}`} onClick={() => set({ visibility: 'public' })}>
                  <b>👥 12기 모두</b><span>{openDay()}에 다 같이 열어요. 그전엔 트리에 장식만 보여요.</span>
                </button>
                <button type="button" role="radio" aria-checked={form.visibility === 'private'} className={`who-opt ${form.visibility === 'private' ? 'on' : ''}`} onClick={() => set({ visibility: 'private' })}>
                  <b>🔒 나만 보기</b><span>트리에 달지 않고 {openDay()}에 나만 열어 봐요.</span>
                </button>
              </div>
            </div>
            {form.visibility === 'public' && <Toggle checked={form.anonymous} onChange={(v) => set({ anonymous: v, show_name_before: v ? false : form.show_name_before })} label="이름 숨기기 (익명)" hint="모두에게 “12기의 어느 동료로부터”로 보여요." />}
            <div className="row gap wrap">
              <button className="btn primary" onClick={hang}>{row?.status === 'done' ? '변경 내용 저장하기' : form.visibility === 'public' ? '트리에 달기' : '저장하기'}</button>
              {row && <button className="btn ghost" onClick={remove}>지우기</button>}
              <SaveState state={save} />
            </div>
            {err && <div className="alert" role="alert">{err}</div>}
            <details className="more">
              <summary>더 하고 싶다면 <span className="muted">(선택 · 사진, 이모지, 트리 위치)</span></summary>
              <div className="stack">
                <PhotoManager parentType="ornament" parentId={row?.id || null} ensureParent={ensureRow} hint={k.photoHint} />
                <Choice label="작은 이모지" value={form.emoji} options={EMOJIS.map((e) => [e, e || '없음']) as any} onChange={(v) => set({ emoji: v })} />
                {form.visibility === 'public' && (
                  <div className="field">
                    <span className="label">트리 위치 <span className="muted">— 트리를 누르거나 끌어서 옮겨요</span></span>
                    <div className="mini-tree"><Tree items={[...others, preview]} ornamentSize={26} placing={{ onPlace: (x, y) => set({ pos_x: x, pos_y: y }) }} /></div>
                    <button className="btn ghost sm" onClick={() => set({ pos_x: null, pos_y: null })}>자동으로 배치하기</button>
                  </div>
                )}
                {!form.anonymous && <Toggle checked={form.show_name_before} onChange={(v) => set({ show_name_before: v })} label="공개 전에도 트리에 내 이름 보이기" hint="내용은 여전히 봉인돼요." />}
              </div>
            </details>
            <p className="muted small">공개일 전까지는 언제든 고치거나 지울 수 있어요.</p>
          </div>
          <div className="stack sticky">
            <div className="preview-box">
              <div className="label light">미리보기</div>
              <div className="preview-orn"><Ornament d={form} size={150} /></div>
            </div>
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
