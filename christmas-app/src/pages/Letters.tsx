import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { openDay, supabase, rpc, LETTER_TYPES, PAPERS, THEMES, ENVELOPES, STAMPS, WAXES, STICKERS, letterTypeLabel, useEvent, errMsg } from '../lib';
import { useMe } from '../auth';
import { Page, Choice, Toggle, SaveState, Loading, Modal } from '../components/UI';
import { PhotoManager, deleteAttachmentsOf } from '../components/Photos';
import { LetterSheet, Envelope, SealAnimation, LetterLook } from '../components/Letter';

type Mate = { id: string; name: string; role: string };
type LetterRow = LetterLook & { id: string; recipient_rid: string; letter_type: string; content: string; anonymous: boolean; status: 'draft' | 'sealed'; created_at: string };

export function useMates() {
  const [m, setM] = useState<Mate[]>([]);
  useEffect(() => { rpc<Mate[]>('classmates').then((d) => setM(d || [])).catch(() => {}); }, []);
  return m;
}

export function LetterList() {
  const mates = useMates();
  const [rows, setRows] = useState<LetterRow[] | null>(null);
  const { revealed } = useEvent();
  const [santaName, setSantaName] = useState('');
  const [santaDone, setSantaDone] = useState(false);
  const [futureDone, setFutureDone] = useState(false);
  useEffect(() => {
    supabase.from('letters').select('*').order('created_at', { ascending: false }).then(({ data }) => setRows((data || []) as LetterRow[]));
    rpc<any[]>('my_santa').then((d) => setSantaName(d?.[0]?.receiver_name || '')).catch(() => {});
    supabase.from('santa_letters').select('status').maybeSingle().then(({ data }) => setSantaDone((data as any)?.status === 'sealed'));
    supabase.from('future_letters').select('status').maybeSingle().then(({ data }) => setFutureDone((data as any)?.status === 'sealed'));
  }, []);
  const nameOf = (id: string) => mates.find((m) => m.id === id)?.name || '동료';
  return (
    <Page title="Dear, You" sub="어떤 편지를 써 볼까요? 카드를 눌러 바로 시작해요." eyebrow="LETTERS">
      <div className="letter-cards">
        <Link to={revealed ? '/mailbox' : '/letters/new'} className="letter-card">
          <span className="lc-icon" aria-hidden="true">💌</span>
          <b>동료에게 편지</b>
          <span className="lc-desc">고마웠던 동료, 응원하고 싶은 동료에게. 받는 사람만 {openDay()}에 열어요. 몇 통이든 괜찮아요.</span>
          {rows && rows.length > 0 && <span className="lc-state">✓ {rows.filter((r) => r.status === 'sealed').length}통 봉인했어요</span>}
          <span className="lc-cta">{revealed ? '우편함 보기' : '편지 쓰기 →'}</span>
        </Link>
        <Link to="/santa" className="letter-card">
          <span className="lc-icon" aria-hidden="true">🎅</span>
          <b>시크릿 산타</b>
          <span className="lc-desc">{santaName ? `내가 몰래 응원할 사람은 ${santaName}님이에요.` : '랜덤으로 정해진 한 명에게 몰래 응원 편지와 마음의 선물을 보내요.'}</span>
          {santaDone && <span className="lc-state">✓ 봉인했어요</span>}
          <span className="lc-cta">{santaDone ? '다시 보기' : '산타 편지 쓰기 →'}</span>
        </Link>
        <Link to="/future" className="letter-card">
          <span className="lc-icon" aria-hidden="true">✉️</span>
          <b>미래의 나에게</b>
          <span className="lc-desc">2027년의 나에게 보내는 편지예요. 나만 볼 수 있어요.</span>
          {futureDone && <span className="lc-state">✓ 봉인했어요</span>}
          <span className="lc-cta">{futureDone ? '다시 보기' : '나에게 쓰기 →'}</span>
        </Link>
      </div>
      <h2 className="h2">내가 쓴 편지</h2>
      {!rows ? <Loading /> : rows.length === 0 ? <p className="muted">아직 동료에게 쓴 편지가 없어요.</p> : (
        <div className="env-grid">
          {rows.map((r) => (
            <Link key={r.id} to={`/letters/${r.id}`} className="env-item">
              <Envelope look={r} to={nameOf(r.recipient_rid)} sealed={r.status === 'sealed'} small />
              <span className="small">{letterTypeLabel(r.letter_type)} · {r.status === 'sealed' ? '봉인됨' : '작성 중'}{r.anonymous ? ' · 익명' : ''}</span>
            </Link>
          ))}
        </div>
      )}
    </Page>
  );
}

const EMPTY = { recipient_rid: '', letter_type: 'thanks', content: '', paper: 'ivory', theme: 'classic', envelope: 'burgundy', stamp: 'tree', wax: 'gold', stickers: [] as string[], anonymous: false };

export function LetterEditor() {
  const { id } = useParams();
  const nav = useNavigate();
  const { me } = useMe();
  const mates = useMates();
  const { revealed } = useEvent();
  const [row, setRow] = useState<LetterRow | null>(null);
  const [f, setF] = useState({ ...EMPTY });
  const [q, setQ] = useState('');
  const [loaded, setLoaded] = useState(id === 'new');
  const [save, setSave] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [err, setErr] = useState('');
  const [preview, setPreview] = useState(false);
  const [sealing, setSealing] = useState(false);
  const dirty = useRef(false);
  const creating = useRef<Promise<string | null> | null>(null);
  const rowId = useRef<string | null>(null);
  const recipient = useRef('');
  recipient.current = f.recipient_rid;

  useEffect(() => {
    if (id === 'new') return;
    supabase.from('letters').select('*').eq('id', id).maybeSingle().then(({ data }) => {
      if (data) { setRow(data as LetterRow); rowId.current = (data as any).id; const d: any = data; setF({ recipient_rid: d.recipient_rid, letter_type: d.letter_type, content: d.content, paper: d.paper, theme: d.theme, envelope: d.envelope, stamp: d.stamp, wax: d.wax, stickers: d.stickers || [], anonymous: d.anonymous }); }
      setLoaded(true);
    });
  }, [id]);

  const set = (p: Partial<typeof f>) => { dirty.current = true; setF((x) => ({ ...x, ...p })); };
  const ensureRow = async (): Promise<string | null> => {
    if (rowId.current) return rowId.current;
    if (!recipient.current) { setErr('먼저 받는 사람을 골라 주세요.'); return null; }
    if (creating.current) return creating.current;
    creating.current = (async () => {
      const { data, error } = await supabase.from('letters').insert({ ...f, recipient_rid: recipient.current, status: 'draft' }).select().single();
      if (error) { setErr(errMsg(error)); return null; }
      rowId.current = (data as any).id; setRow(data as LetterRow); return (data as any).id;
    })();
    const r = await creating.current; creating.current = null; return r;
  };

  useEffect(() => {
    if (!loaded || revealed || !dirty.current || !f.recipient_rid) return;
    const t = setTimeout(async () => {
      if (!row && !f.content.trim()) return;
      setSave('saving');
      try {
        const rid = await ensureRow(); if (!rid) throw new Error();
        const { error } = await supabase.from('letters').update(f).eq('id', rid);
        if (error) throw error;
        dirty.current = false; setSave('saved');
      } catch { setSave('error'); }
    }, 900);
    return () => clearTimeout(t);
  }, [f, loaded]);

  const seal = async () => {
    setErr('');
    if (!f.recipient_rid) return setErr('받는 사람을 골라 주세요.');
    if (!f.content.trim()) return setErr('편지 내용을 적어 주세요.');
    const rid = await ensureRow(); if (!rid) return;
    const { error } = await supabase.from('letters').update({ ...f, status: 'sealed' }).eq('id', rid);
    if (error) return setErr(errMsg(error));
    dirty.current = false; setPreview(false); setSealing(true);
  };
  const remove = async () => {
    if (!row || !confirm('이 편지를 지울까요?')) return;
    await deleteAttachmentsOf('letter', row.id);
    const { error } = await supabase.from('letters').delete().eq('id', row.id);
    if (error) setErr(errMsg(error)); else nav('/letters');
  };

  const toName = mates.find((m) => m.id === f.recipient_rid)?.name;
  const filtered = useMemo(() => mates.filter((m) => m.name.includes(q.trim())), [mates, q]);
  const guide = LETTER_TYPES.find((t) => t[0] === f.letter_type)?.[2];
  const locked = revealed;

  if (!loaded) return <Page title="편지"><Loading /></Page>;
  if (id !== 'new' && !row) return <Page title="편지"><p className="muted">편지를 찾을 수 없어요.</p></Page>;

  return (
    <Page title="Dear, You" sub="받는 사람만 열어볼 수 있는 편지" eyebrow="WRITE A LETTER">
      {locked ? (
        <LetterSheet look={f} to={toName} from={f.anonymous ? null : me?.name} type={f.letter_type} content={f.content} photos={{ type: 'letter', id: row?.id || null }} />
      ) : (
        <div className="editor-grid">
          <div className="paper card-pad stack">
            <div className="field"><span className="label">From</span><div className="fixed">{me?.name}</div></div>
            <div className="field">
              <span className="label">To</span>
              {toName ? (
                <div className="row gap"><div className="fixed">{toName}</div><button className="link" onClick={() => set({ recipient_rid: '' })}>바꾸기</button></div>
              ) : (
                <>
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="동료 이름 검색" aria-label="동료 이름 검색" />
                  <div className="mate-list">
                    {filtered.map((m) => <button key={m.id} type="button" className="chip" onClick={() => set({ recipient_rid: m.id })}>{m.role === 'admin' ? `${m.name} 강사님` : m.name}</button>)}
                    {!filtered.length && <span className="muted small">찾는 이름이 없어요.</span>}
                  </div>
                </>
              )}
            </div>
            <Choice label="편지 유형" value={f.letter_type} options={LETTER_TYPES.map((t) => [t[0], t[1]]) as any} onChange={(v) => set({ letter_type: v })} />
            {guide && <p className="hint">✍️ {guide}</p>}
            <label className="field">
              <span className="label">편지 내용 <span className="muted">({f.content.length}/1500)</span></span>
              <textarea rows={9} maxLength={1500} value={f.content} onChange={(e) => set({ content: e.target.value })} placeholder="사실 너에게 꼭 해주고 싶었던 말이 있어. 함께 프로젝트를 하면서…" />
            </label>
            <details className="more">
              <summary>편지지·봉투 꾸미기 <span className="muted">(선택 · 색, 우표, 왁스, 스티커, 사진)</span></summary>
              <div className="stack">
            <Choice label="편지지 색상" value={f.paper} options={Object.entries(PAPERS).map(([k, v]) => [k, v.label]) as any} onChange={(v) => set({ paper: v })}
              render={(v, l) => <><span className="swatch" style={{ background: PAPERS[v].bg }} />{l}</>} />
            <Choice label="편지지 테마" value={f.theme} options={Object.entries(THEMES) as any} onChange={(v) => set({ theme: v })} />
            <Choice label="봉투 색상" value={f.envelope} options={Object.entries(ENVELOPES).map(([k, v]) => [k, v.label]) as any} onChange={(v) => set({ envelope: v })}
              render={(v, l) => <><span className="swatch" style={{ background: ENVELOPES[v].bg }} />{l}</>} />
            <Choice label="크리스마스 우표" value={f.stamp} options={Object.entries(STAMPS).map(([k, v]) => [k, `${v[0]} ${v[1]}`]) as any} onChange={(v) => set({ stamp: v })} />
            <Choice label="왁스 실링" value={f.wax} options={Object.entries(WAXES).map(([k, v]) => [k, v[1]]) as any} onChange={(v) => set({ wax: v })}
              render={(v, l) => <><span className="swatch round" style={{ background: WAXES[v][0] }} />{l}</>} />
            <div className="field">
              <span className="label">스티커 <span className="muted">(최대 8개)</span></span>
              <div className="chips">
                {STICKERS.map((s) => {
                  const on = f.stickers.includes(s);
                  return <button key={s} type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on}
                    onClick={() => set({ stickers: on ? f.stickers.filter((x) => x !== s) : f.stickers.length < 8 ? [...f.stickers, s] : f.stickers })}>{s}</button>;
                })}
              </div>
            </div>
            <PhotoManager parentType="letter" parentId={row?.id || null} ensureParent={ensureRow} hint="함께 찍은 사진, 직접 만든 카드" />
              </div>
            </details>
            <Toggle checked={f.anonymous} onChange={(v) => set({ anonymous: v })} label="익명으로 보내기" hint="받는 사람에게 “12기의 어느 동료로부터”로 보여요." />
          </div>
          <div className="stack sticky">
            <div className="label light">미리보기</div>
            <LetterSheet look={f} to={toName} from={f.anonymous ? null : me?.name} type={f.letter_type} content={f.content} />
            <Envelope look={f} to={toName} />
            <div className="row gap wrap">
              <button className="btn ghost" onClick={() => setPreview(true)}>완성된 편지 미리보기</button>
              <button className="btn primary" onClick={seal}>{row?.status === 'sealed' ? '수정 내용 봉인하기' : `${openDay()}까지 봉인하기 🔒`}</button>
              {row && <button className="btn ghost" onClick={remove}>지우기</button>}
            </div>
            <SaveState state={save} />
            {err && <div className="alert" role="alert">{err}</div>}
            <p className="muted small">봉인한 뒤에도 공개일 전까지는 고칠 수 있어요. 봉인하지 않은 편지는 전달되지 않아요.</p>
          </div>
        </div>
      )}
      <Modal open={preview} onClose={() => setPreview(false)} label="완성된 편지 미리보기" wide>
        <LetterSheet look={f} to={toName} from={f.anonymous ? null : me?.name} type={f.letter_type} content={f.content} photos={{ type: 'letter', id: row?.id || null }} />
        <div className="row gap center"><button className="btn primary" onClick={seal}>이대로 봉인하기</button></div>
      </Modal>
      {sealing && <SealAnimation look={f} onDone={() => nav('/letters')} />}
    </Page>
  );
}
