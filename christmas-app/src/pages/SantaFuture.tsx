import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase, rpc, GIFTS, useEvent, errMsg, saveNodeAsImage, downloadBlob, openDay } from '../lib';
import { useMe } from '../auth';
import { Page, Toggle, SaveState, Loading } from '../components/UI';
import { PhotoManager } from '../components/Photos';
import { LetterSheet, SealAnimation } from '../components/Letter';

function useDraft<T extends Record<string, any>>(table: string, initial: T, revealed: boolean) {
  const [row, setRow] = useState<any>(null);
  const [f, setF] = useState<T>(initial);
  const [loaded, setLoaded] = useState(false);
  const [save, setSave] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const dirty = useRef(false);
  const creating = useRef<Promise<string | null> | null>(null);
  const rowId = useRef<string | null>(null);
  const [err, setErr] = useState('');
  const keys = Object.keys(initial);

  const reload = async () => {
    const { data } = await supabase.from(table).select('*').maybeSingle();
    if (data) { setRow(data); rowId.current = (data as any).id; const pick: any = {}; keys.forEach((k) => (pick[k] = (data as any)[k] ?? (initial as any)[k])); setF(pick); }
    setLoaded(true);
  };
  useEffect(() => { reload(); }, []);
  const set = (p: Partial<T>) => { dirty.current = true; setF((x) => ({ ...x, ...p })); };
  const ensureRow = async (): Promise<string | null> => {
    if (rowId.current) return rowId.current;
    if (creating.current) return creating.current;
    creating.current = (async () => {
      const { data, error } = await supabase.from(table).insert({ ...f, status: 'draft' }).select().single();
      if (error) { setErr(errMsg(error)); return null; }
      rowId.current = (data as any).id; setRow(data); return (data as any).id;
    })();
    const r = await creating.current; creating.current = null; return r;
  };
  useEffect(() => {
    if (!loaded || revealed || !dirty.current) return;
    const t = setTimeout(async () => {
      if (!row && !String(f.content || '').trim()) return;
      setSave('saving');
      try {
        const id = await ensureRow(); if (!id) throw new Error();
        const { error } = await supabase.from(table).update(f as any).eq('id', id);
        if (error) throw error;
        dirty.current = false; setSave('saved');
      } catch { setSave('error'); }
    }, 900);
    return () => clearTimeout(t);
  }, [f, loaded]);
  const seal = async () => {
    setErr('');
    if (!String(f.content || '').trim()) { setErr('내용을 적어 주세요.'); return false; }
    const id = await ensureRow(); if (!id) return false;
    const { error } = await supabase.from(table).update({ ...f, status: 'sealed' }).eq('id', id);
    if (error) { setErr(errMsg(error)); return false; }
    dirty.current = false; setRow((r: any) => ({ ...r, status: 'sealed' })); return true;
  };
  return { row, f, set, loaded, save, err, setErr, ensureRow, seal };
}

export function Santa() {
  const { revealed } = useEvent();
  const { me } = useMe();
  const nav = useNavigate();
  const [target, setTarget] = useState<{ receiver_rid: string; receiver_name: string } | null | undefined>(undefined);
  useEffect(() => { rpc<any[]>('my_santa').then((d) => setTarget(d?.[0] || null)).catch(() => setTarget(null)); }, []);
  const d = useDraft('santa_letters', { content: '', gift: null as string | null, anonymous: true }, revealed);
  const [sealing, setSealing] = useState(false);
  const look = { paper: 'snow', theme: 'pine', envelope: 'forest', stamp: 'gift', wax: 'red', stickers: ['🎁', '✨'] };

  if (target === undefined || (target && !d.loaded)) return <Page title="Secret Santa"><Loading /></Page>;
  if (!target) return (
    <Page title="Secret Santa" sub="34명 모두가 정확히 한 통의 응원 편지를 받을 수 있도록, 선생님이 명단을 확정한 뒤 산타 짝을 배정해요." eyebrow="SECRET SANTA">
      <div className="paper card-pad"><p>아직 시크릿 산타 배정 전이에요. 배정되면 이곳에 내가 응원할 동료의 이름이 나타나요.</p></div>
    </Page>
  );
  return (
    <Page title="Secret Santa" sub="랜덤으로 정해진 한 명의 동료에게 응원 편지와 마음의 선물을 보내요." eyebrow="SECRET SANTA">
      <div className="santa-banner"><span aria-hidden="true">🎅</span> 당신이 이번 크리스마스에 응원할 사람은 <b>{target.receiver_name}</b>님입니다.</div>
      {revealed ? (
        <LetterSheet look={look} to={target.receiver_name} from={d.f.anonymous ? null : me?.name} type="santa" content={d.f.content} gift={d.f.gift} photos={{ type: 'santa', id: d.row?.id || null }} />
      ) : (
        <div className="editor-grid">
          <div className="paper card-pad stack">
            <ul className="guide">
              <li>이 사람에게서 발견한 좋은 점은 무엇인가요?</li>
              <li>앞으로 어떤 일이 생겼으면 좋겠나요?</li>
              <li>이 사람에게 선물하고 싶은 마음은 무엇인가요?</li>
            </ul>
            <label className="field"><span className="label">응원 편지 <span className="muted">({d.f.content.length}/1500)</span></span>
              <textarea rows={9} maxLength={1500} value={d.f.content} onChange={(e) => d.set({ content: e.target.value })} /></label>
            <div className="field">
              <span className="label">디지털 선물 하나 고르기 <span className="muted">— 돈이나 물건이 아닌 마음을 선물해요</span></span>
              <div className="gift-grid">
                {Object.entries(GIFTS).map(([k, [e, l]]) => (
                  <button key={k} type="button" className={`gift ${d.f.gift === k ? 'on' : ''}`} aria-pressed={d.f.gift === k} onClick={() => d.set({ gift: d.f.gift === k ? null : k })}>
                    <span aria-hidden="true">{e}</span>{l}
                  </button>
                ))}
              </div>
            </div>
            <PhotoManager parentType="santa" parentId={d.row?.id || null} ensureParent={d.ensureRow} hint="디지털 선물 이미지, 응원 짤" />
            <Toggle checked={!d.f.anonymous} onChange={(v) => d.set({ anonymous: !v })} label="내 이름 공개하기" hint="기본은 익명이에요." />
          </div>
          <div className="stack sticky">
            <div className="label light">미리보기</div>
            <LetterSheet look={look} to={target.receiver_name} from={d.f.anonymous ? null : me?.name} type="santa" content={d.f.content} gift={d.f.gift} />
            <div className="row gap"><button className="btn primary" onClick={async () => { if (await d.seal()) setSealing(true); }}>{d.row?.status === 'sealed' ? '수정 내용 봉인하기' : '산타 편지 봉인하기 🔒'}</button><SaveState state={d.save} /></div>
            {d.err && <div className="alert">{d.err}</div>}
          </div>
        </div>
      )}
      {sealing && <SealAnimation look={look} onDone={() => nav('/')} />}
    </Page>
  );
}

export function Future() {
  const { revealed } = useEvent();
  const { me } = useMe();
  const nav = useNavigate();
  const d = useDraft('future_letters', { content: '' }, revealed);
  const [sealing, setSealing] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  const look = { paper: 'night', theme: 'starry', envelope: 'navy', stamp: 'star', wax: 'silver', stickers: [] };
  if (!d.loaded) return <Page title="Dear, Future Me"><Loading /></Page>;

  if (revealed) {
    return (
      <Page title="Dear, Future Me" sub="크리스마스의 내가 보낸 편지가 도착했어요." eyebrow="TO MYSELF">
        {d.row && d.row.content ? (
          <>
            <LetterSheet ref={sheet} look={look} to={`2027년의 ${me?.name}`} from={`2026년 12월의 ${me?.name}`} type="free" content={d.f.content} photos={{ type: 'future', id: d.row.id }} />
            <div className="row gap center">
              <button className="btn ghost" onClick={() => saveNodeAsImage(sheet.current, '미래의-나에게.png')}>이미지 카드로 저장</button>
              <button className="btn ghost" onClick={() => downloadBlob(new Blob([`Dear, Future Me\n\n${d.f.content}\n\n— 2026년 12월의 ${me?.name}`], { type: 'text/plain;charset=utf-8' }), '미래의-나에게.txt')}>텍스트 파일로 저장</button>
            </div>
          </>
        ) : <p className="muted">이번에는 미래의 나에게 쓴 편지가 없어요.</p>}
      </Page>
    );
  }
  return (
    <Page title="Dear, Future Me" sub="2027년의 나에게 보내는 편지예요. 오직 나만 볼 수 있어요." eyebrow="TO MYSELF">
      <div className="editor-grid">
        <div className="paper card-pad stack">
          <ul className="guide">
            <li>지금 나는 어떤 마음으로 하루하루를 보내고 있나요?</li>
            <li>내년에 꼭 이루고 싶은 것은 무엇인가요?</li>
            <li>미래의 내가 잊지 않았으면 하는 것은 무엇인가요?</li>
            <li>힘든 순간에 이 편지를 읽는 나에게 어떤 말을 해주고 싶나요?</li>
          </ul>
          <label className="field"><span className="label">편지 <span className="muted">({d.f.content.length}/2000)</span></span>
            <textarea rows={12} maxLength={2000} value={d.f.content} onChange={(e) => d.set({ content: e.target.value })} /></label>
          <PhotoManager parentType="future" parentId={d.row?.id || null} ensureParent={d.ensureRow} hint="현재의 내 모습, 위시리스트" />
        </div>
        <div className="stack sticky">
          <div className="label light">미리보기</div>
          <LetterSheet look={look} to={`2027년의 ${me?.name}`} from={`2026년 12월의 ${me?.name}`} type="free" content={d.f.content} />
          <div className="row gap"><button className="btn primary" onClick={async () => { if (await d.seal()) setSealing(true); }}>{d.row?.status === 'sealed' ? '수정 내용 봉인하기' : `${openDay()}까지 봉인하기 🔒`}</button><SaveState state={d.save} /></div>
          {d.err && <div className="alert">{d.err}</div>}
        </div>
      </div>
      {sealing && <SealAnimation look={look} onDone={() => nav('/')} message={<>미래의 나에게 보내는 편지가 봉인되었어요.<br />{openDay()} 아침, 다시 열어볼 수 있어요.</>} />}
    </Page>
  );
}
