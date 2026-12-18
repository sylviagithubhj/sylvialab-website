import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase, rpc, useEvent, errMsg, saveNodeAsImage, letterTypeLabel, openDay } from '../lib';
import { useMe } from '../auth';
import { Page, Loading, Modal, Sealed } from '../components/UI';
import { Envelope, LetterSheet } from '../components/Letter';

type Item = { item_id: string; item_kind: 'letter' | 'santa' | 'instructor'; parent_id: string | null; letter_type: string; content: string; paper: string; theme: string; envelope: string; stamp: string; wax: string; stickers: string[]; gift: string | null; sender_name: string | null; created_at: string; is_read: boolean };

export default function Mailbox() {
  const { revealed } = useEvent();
  const { me } = useMe();
  const [sp, setSp] = useSearchParams();
  const filter = sp.get('f');
  const [items, setItems] = useState<Item[] | null>(null);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState<Item | null>(null);
  const [opening, setOpening] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!revealed) return;
    rpc<Item[]>('my_mailbox').then((d) => setItems(d || [])).catch((e) => setErr(errMsg(e)));
  }, [revealed]);

  const openItem = async (it: Item) => {
    setOpening(true); setOpen(it);
    setTimeout(() => setOpening(false), window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 1100);
    if (!it.is_read) {
      await supabase.from('mail_reads').insert({ item_id: it.item_id });
      setItems((xs) => xs?.map((x) => (x.item_id === it.item_id ? { ...x, is_read: true } : x)) || null);
    }
  };

  if (!revealed) return (
    <Page title="나의 우편함" eyebrow="MAILBOX">
      <div className="paper card-pad center"><Sealed text={`우편함은 ${openDay()} 아침까지 봉인되어 있어요. 몇 통이 왔는지도 그날 알게 돼요.`} /></div>
    </Page>
  );
  const list = (items || []).filter((i) => (filter === 'santa' ? i.item_kind === 'santa' : true));
  const order = (i: Item) => (i.item_kind === 'instructor' ? 0 : i.item_kind === 'santa' ? 1 : 2);
  list.sort((a, b) => order(a) - order(b) || Date.parse(a.created_at) - Date.parse(b.created_at));
  const unread = list.filter((i) => !i.is_read).length;

  return (
    <Page title={filter === 'santa' ? '시크릿 산타' : '나의 우편함'} sub="나에게 도착한 마음" eyebrow="MAILBOX">
      <div className="row gap wrap">
        <button className={`chip ${!filter ? 'on' : ''}`} onClick={() => setSp({})}>전체</button>
        <button className={`chip ${filter === 'santa' ? 'on' : ''}`} onClick={() => setSp({ f: 'santa' })}>시크릿 산타</button>
        {items && <span className="muted small">읽지 않은 편지 {unread}통</span>}
      </div>
      {err && <div className="alert">{err}</div>}
      {!items ? <Loading /> : list.length === 0 ? (
        <p className="muted">{filter === 'santa' ? '시크릿 산타 편지가 아직 도착하지 않았어요.' : '아직 도착한 편지가 없어요.'}</p>
      ) : (
        <div className="env-grid big">
          {list.map((it) => (
            <button key={it.item_id} className={`env-item ${it.is_read ? 'read' : 'unread'}`} onClick={() => openItem(it)}>
              <Envelope look={it} to={me?.name} sealed={!it.is_read} small />
              <span className="small">{it.item_kind === 'instructor' ? '강사님의 특별한 선물' : letterTypeLabel(it.letter_type)}{!it.is_read && <b className="dot"> · 새 편지</b>}</span>
            </button>
          ))}
        </div>
      )}
      <Modal open={!!open} onClose={() => setOpen(null)} label="편지 읽기" wide>
        {open && (opening ? (
          <div className="opening"><Envelope look={open} to={me?.name} sealed={false} /><div className="opening-paper" /></div>
        ) : (
          <>
            <LetterSheet ref={sheet} look={open} to={me?.name} from={open.sender_name} type={open.item_kind === 'santa' ? 'santa' : open.letter_type} content={open.content} gift={open.gift}
              photos={open.parent_id && open.item_kind !== 'instructor' ? { type: open.item_kind, id: open.parent_id } : undefined} />
            <div className="row gap center"><button className="btn ghost" onClick={() => saveNodeAsImage(sheet.current, '크리스마스-편지.png')}>이미지 카드로 저장</button></div>
          </>
        ))}
      </Modal>
    </Page>
  );
}
