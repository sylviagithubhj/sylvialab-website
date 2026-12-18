import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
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

const randomPreset = () => PRESETS[Math.floor(Math.random() * PRESETS.length)];

// 막막할 때 눌러서 시작하는 한 마디
const STARTERS: Record<string, string[]> = {
  wish: ['내년 이맘때 나는', '꼭 해 보고 싶은 건', '작게라도 이루고 싶은 건'],
  praise: ['올해 나 진짜 잘한 건', '힘들었는데도', '처음으로 해낸 건'],
  moment: ['그날 다 같이', '갑자기 웃음이 터졌던 건', '아직도 생각나는 건'],
  leave: ['이제 그만할래요,', '2027년에는 안 할 거예요,', '내려놓고 싶은 건'],
  together: ['12기 모두', '우리 다 같이', '각자의 자리에서'],
};
// 많이 달수록 다음 목표가 보여요
const GOALS = [1, 3, 5, 10, 15, 20, 30, 40];
const nextGoal = (n: number) => GOALS.find((g) => g > n) || 40;
const cheer = (n: number) =>
  n === 0 ? '첫 번째 오너먼트를 달아 볼까요? 한 줄이면 충분해요.'
  : n < 3 ? '좋아요! 질문마다 하나씩 달아 보면 금방이에요.'
  : n < 5 ? '트리가 점점 반짝여요. 생각나는 대로 더 적어 봐요.'
  : n < 10 ? '와, 벌써 이만큼! 열 개까지 가 볼까요?'
  : n < 20 ? '12기 트리를 혼자 다 채울 기세예요 🎄'
  : '트리의 주인공이에요. 그래도 생각나면 더 달아도 돼요!';

// 포스트잇처럼 금방 쓰고, 랜덤 오너먼트로 바로 트리에 달아요. 같은 질문에 여러 개 달 수 있어요.
export function OrnamentList() {
  const [sp, setSp] = useSearchParams();
  const { revealed } = useEvent();
  const kid = (KINDS.find((x) => x.id === sp.get('k'))?.id || 'wish') as Kind;
  const k = kindOf(kid);
  const [mine, setMine] = useState<Row[] | null>(null);
  const [text, setText] = useState('');
  const [showName, setShowName] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [pop, setPop] = useState<{ key: number; d: any } | null>(null);
  const [moreQ, setMoreQ] = useState(!k.core);
  const { rows: decor } = useLiveTree();
  const box = useRef<HTMLTextAreaElement>(null);
  const load = () => supabase.from('ornaments').select('*').eq('status', 'done').order('created_at', { ascending: false }).then(({ data }) => setMine((data || []) as Row[]));
  useEffect(() => { load(); }, []);
  const pick = (id: string) => { setSp({ k: id }, { replace: true }); setErr(''); };

  const hang = async (e?: React.FormEvent) => {
    e?.preventDefault(); setErr('');
    if (!text.trim()) { setErr('한 줄만 적어 주세요.'); return; }
    setBusy(true);
    const p = randomPreset();
    const { error } = await supabase.from('ornaments').insert({
      kind: k.id, content: text.trim(), shape: p.shape, color: p.color, finish: p.finish, pattern: p.pattern,
      emoji: '', anonymous: !showName, visibility: 'public', status: 'done',
    });
    setBusy(false);
    if (error) { setErr(errMsg(error)); return; }
    setText(''); setPop({ key: Date.now(), d: p }); load();
    setTimeout(() => setPop(null), 3200);
    box.current?.focus();
  };
  const remove = async (r: Row) => {
    if (!confirm('이 오너먼트를 지울까요?')) return;
    await deleteAttachmentsOf('ornament', r.id);
    const { error } = await supabase.from('ornaments').delete().eq('id', r.id);
    if (error) setErr(errMsg(error)); else load();
  };
  const count = (id: string) => (mine || []).filter((r) => r.kind === id).length;
  const total = mine?.length || 0;
  const goal = nextGoal(total);
  const emptyKind = KINDS.find((x) => x.core && x.id !== k.id && !count(x.id));

  return (
    <Page title="소원 오너먼트" sub={`한 줄이면 충분해요. 생각나는 만큼 여러 개 달수록 12기 트리가 풍성해져요. ${openDay()}에 모두 함께 열어 봐요.`} eyebrow="MY ORNAMENTS">
      {!revealed && (<>
        <div className="orn-progress" aria-live="polite">
          <div className="row between wrap gap">
            <b>내 오너먼트 {total}개 <span className="muted small">· 다음 목표 {goal}개</span></b>
            <span className="small muted">지금 12기 트리에 {Math.max(decor.length, total)}개가 달려 있어요</span>
          </div>
          <div className="orn-bar"><i style={{ width: `${Math.min(100, (total / goal) * 100)}%` }} /></div>
          <span className="small">{cheer(total)}</span>
        </div>
        <form className="paper card-pad stack postit" onSubmit={hang}>
          <div className="chips q-chips" role="radiogroup" aria-label="질문 고르기">
            {KINDS.filter((x) => x.core || moreQ).map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={x.id === k.id} className={`chip ${x.id === k.id ? 'on' : ''}`} onClick={() => pick(x.id)}>
                {x.title}{count(x.id) ? ` · ${count(x.id)}` : x.core ? <span className="q-empty" aria-label="아직 비어 있어요" /> : null}
              </button>
            ))}
            {!moreQ && <button type="button" className="chip ghost-chip" onClick={() => setMoreQ(true)}>＋ 가벼운 질문</button>}
          </div>
          <label className="field">
            <span className="label q-text">{k.q}</span>
            <textarea ref={box} rows={3} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} placeholder={`예: ${k.ex}`}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) hang(); }} />
          </label>
          {!text && STARTERS[k.id] && (
            <div className="chips starters">
              <span className="small muted">막막하면 눌러서 시작해요</span>
              {STARTERS[k.id].map((t) => <button key={t} type="button" className="chip ghost-chip" onClick={() => { setText(t + ' '); box.current?.focus(); }}>{t}…</button>)}
            </div>
          )}
          <div className="row gap wrap between">
            <Toggle checked={showName} onChange={setShowName} label="내 이름 보이기" hint={showName ? '내 이름과 함께 올라가요.' : '이름은 가려져서 올라가요.'} />
            <button className="btn primary" disabled={busy}>{busy ? '다는 중…' : '트리에 달기 ✨'}</button>
          </div>
          {err && <div className="alert" role="alert">{err}</div>}
          {pop && (
            <div className="pop-done" key={pop.key} role="status">
              <span className="pop-orn"><Ornament d={pop.d} size={56} /></span>
              <span className="stack tight">
                <b>{total}번째 오너먼트를 달았어요!</b>
                <span className="small">{total < goal ? `${goal - total}개만 더 달면 ${goal}개예요. ` : ''}떠오르는 게 있으면 바로 하나 더 적어 봐요.</span>
                {emptyKind && count(k.id) >= 2 && <button type="button" className="link small" onClick={() => pick(emptyKind.id)}>‘{emptyKind.title}’에도 달아 볼까요? →</button>}
              </span>
            </div>
          )}
        </form>
      </>)}
      <h2 className="h2">내가 단 오너먼트 {mine ? `${mine.length}개` : ''}</h2>
      {!mine ? <Loading /> : mine.length === 0 ? <p className="muted">아직 없어요. 위에 첫 소원을 적어 보세요. 거창하지 않아도 괜찮아요.</p> : (
        <div className="my-orns">
          {mine.map((r) => (
            <div key={r.id} className="my-orn">
              <Ornament d={r} size={44} />
              <div className="my-orn-body">
                <div className="small gold">{kindOf(r.kind).title}{r.visibility === 'private' ? ' · 🔒 나만 보기' : r.anonymous ? ' · 이름 가림' : ' · 이름 보임'}</div>
                <div className="clip">{r.content}</div>
              </div>
              {!revealed && <div className="row gap">
                <Link className="link small" to={`/ornaments/${r.id}`}>꾸미기</Link>
                <button className="link small" onClick={() => remove(r)}>지우기</button>
              </div>}
            </div>
          ))}
        </div>
      )}
    </Page>
  );
}

export function OrnamentEditor() {
  const { kind: oid } = useParams();
  if (oid && KINDS.some((x) => x.id === oid)) return <Navigate to={`/ornaments?k=${oid}`} replace />;
  return <OrnamentEditorById id={oid || ''} />;
}

function OrnamentEditorById({ id: oid }: { id: string }) {
  const [kindId, setKindId] = useState<string>('wish');
  const k = kindOf(kindId);
  const nav = useNavigate();
  const { revealed } = useEvent();
  const { rows: decor } = useLiveTree();
  const [row, setRow] = useState<Row | null>(null);
  const [form, setForm] = useState<Omit<Row, 'id' | 'kind' | 'status'>>({ content: '', ...presetFor(k.shape), emoji: '', anonymous: true, show_name_before: false, visibility: 'public', pos_x: null, pos_y: null });
  const [loaded, setLoaded] = useState(false);
  const [save, setSave] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [err, setErr] = useState('');
  const [flying, setFlying] = useState(false);
  const dirty = useRef(false);
  const creating = useRef<Promise<string | null> | null>(null);
  const rowId = useRef<string | null>(null);

  useEffect(() => {
    supabase.from('ornaments').select('*').eq('id', oid).maybeSingle().then(({ data }) => {
      if (data) { setKindId((data as any).kind); setRow(data as Row); rowId.current = (data as any).id; const d: any = data; setForm({ content: d.content, shape: d.shape, color: d.color, finish: d.finish, pattern: d.pattern, emoji: d.emoji, anonymous: d.anonymous, show_name_before: d.show_name_before, visibility: d.visibility, pos_x: d.pos_x, pos_y: d.pos_y }); }
      setLoaded(true);
    });
  }, [oid]);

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
    nav(`/ornaments?k=${k.id}`);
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
            {form.visibility === 'public' ? (
              <div className="share-note">
                <b>👥 {openDay()}에 12기 모두와 함께 열어요</b>
                <span>{form.anonymous ? '이름은 가려져서 “12기의 어느 동료로부터”로 올라가요.' : '내 이름과 함께 올라가요.'}</span>
                <Toggle checked={!form.anonymous} onChange={(v) => set({ anonymous: !v, show_name_before: v ? form.show_name_before : false })} label="내 이름 보이기" />
              </div>
            ) : (
              <div className="share-note"><b>🔒 나만 보기</b><span>트리에 달지 않고 {openDay()}에 나만 열어 봐요.</span></div>
            )}
            <div className="row gap wrap">
              <button className="btn primary" onClick={hang}>{row?.status === 'done' ? '변경 내용 저장하기' : form.visibility === 'public' ? '트리에 달기' : '저장하기'}</button>
              {row && <button className="btn ghost" onClick={remove}>지우기</button>}
              <SaveState state={save} />
            </div>
            {err && <div className="alert" role="alert">{err}</div>}
            <details className="more">
              <summary>더 하고 싶다면 <span className="muted">(선택 · 사진, 이모지, 위치, 나만 보기)</span></summary>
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
                <Toggle checked={form.visibility === 'private'} onChange={(v) => set({ visibility: v ? 'private' : 'public' })} label="나만 보기" hint="트리에 달지 않고 공개일에 나만 열어 봐요." />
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
