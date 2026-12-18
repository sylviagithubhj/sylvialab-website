import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase, rpc, KINDS, kindOf, useEvent, errMsg, openDay } from '../lib';
import Tree from '../components/Tree';
import Ornament from '../components/Ornament';
import { Page, Loading, Modal, Sealed } from '../components/UI';
import { PhotoGallery } from '../components/Photos';

export type PubOrn = { id: string; kind: string; shape: string; color: string; finish: string; pattern: string; emoji: string; pos_x: number | null; pos_y: number | null; author_name: string | null; content: string | null; photo_count: number; hearted: boolean; is_mine: boolean };

export function OrnamentCard({ o, sample, onHeart, onReport }: { o: PubOrn; sample?: boolean; onHeart?: () => void; onReport?: () => void }) {
  const k = kindOf(o.kind);
  return (
    <div className="xmas-card">
      <div className="xmas-card-top"><Ornament d={o} size={84} /></div>
      <div className="eyebrow dark">{k.title}</div>
      <p className="xmas-card-q">{k.q}</p>
      <p className="xmas-card-body hand">{o.content}</p>
      {o.photo_count > 0 && !sample && <PhotoGallery parentType="ornament" parentId={o.id} />}
      <p className="xmas-card-from">{o.author_name ? `${o.author_name}님으로부터` : '12기의 어느 동료로부터'}</p>
      {!sample && (
        <div className="row gap center">
          {!o.is_mine && <button className={`heart ${o.hearted ? 'on' : ''}`} onClick={onHeart} aria-pressed={o.hearted}>{o.hearted ? '♥ 마음을 남겼어요' : '♡ 따뜻한 마음 남기기'}</button>}
          {!o.is_mine && <button className="link small" onClick={onReport}>신고하기</button>}
        </div>
      )}
    </div>
  );
}

export function TreeExplorer({ data, sample }: { data: PubOrn[]; sample?: boolean }) {
  const [sp, setSp] = useSearchParams();
  const [items, setItems] = useState<PubOrn[]>(data);
  const [zoom, setZoom] = useState(1);
  const [view, setView] = useState<'tree' | 'list'>('tree');
  const kf = sp.get('k') || '';
  const openId = sp.get('o');
  const [reportFor, setReportFor] = useState<PubOrn | null>(null);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => setItems(data), [data]);

  const shown = useMemo(() => items.filter((o) => !kf || o.kind === kf), [items, kf]);
  const open = items.find((o) => o.id === openId) || null;
  const setOpen = (id: string | null) => { const n = new URLSearchParams(sp); id ? n.set('o', id) : n.delete('o'); setSp(n, { replace: true }); };

  const heart = async (o: PubOrn) => {
    if (o.hearted) await supabase.from('reactions').delete().eq('ornament_id', o.id);
    else await supabase.from('reactions').insert({ ornament_id: o.id });
    setItems((xs) => xs.map((x) => (x.id === o.id ? { ...x, hearted: !o.hearted } : x)));
  };
  const report = async () => {
    if (!reportFor) return;
    const { error } = await supabase.from('reports').insert({ target_type: 'ornament', target_id: reportFor.id, reason });
    setNote(error ? errMsg(error) : '신고가 접수되었어요. 선생님이 확인할게요.');
    setReason('');
  };

  return (
    <>
      <div className="toolbar">
        <div className="chips">
          <button className={`chip ${!kf ? 'on' : ''}`} onClick={() => setSp({})}>전체 {items.length}</button>
          {KINDS.map((k) => {
            const n = items.filter((o) => o.kind === k.id).length;
            return n ? <button key={k.id} className={`chip ${kf === k.id ? 'on' : ''}`} onClick={() => setSp({ k: k.id })}>{k.title} {n}</button> : null;
          })}
        </div>
        <div className="row gap">
          <button className={`chip ${view === 'tree' ? 'on' : ''}`} onClick={() => setView('tree')}>트리로 보기</button>
          <button className={`chip ${view === 'list' ? 'on' : ''}`} onClick={() => setView('list')}>전체 목록</button>
          {view === 'tree' && <>
            <button className="chip" onClick={() => setZoom((z) => Math.max(1, z - 0.5))} aria-label="축소">−</button>
            <button className="chip" onClick={() => setZoom((z) => Math.min(3, z + 0.5))} aria-label="확대">+</button>
          </>}
        </div>
      </div>
      {view === 'tree' ? (
        <div className="zoom-wrap">
          <div className="zoom-inner" style={{ width: `${zoom * 100}%` }}>
            <Tree items={shown.map((o) => ({ ...o, name: null }))} starLit onPick={(id) => setOpen(id)} ornamentSize={Math.round(34 * Math.min(zoom, 1.6))} />
          </div>
        </div>
      ) : (
        <div className="orn-list">
          {shown.map((o) => (
            <button key={o.id} className="orn-row" onClick={() => setOpen(o.id)}>
              <Ornament d={o} size={40} />
              <span><b>{kindOf(o.kind).title}</b><span className="muted small"> · {o.author_name || '익명'}</span><br /><span className="clip">{o.content}</span></span>
            </button>
          ))}
        </div>
      )}
      <Modal open={!!open} onClose={() => setOpen(null)} label="오너먼트 카드">
        {open && <OrnamentCard o={open} sample={sample} onHeart={() => heart(open)} onReport={() => { setReportFor(open); setNote(''); }} />}
      </Modal>
      <Modal open={!!reportFor} onClose={() => setReportFor(null)} label="신고하기">
        <h3>이 오너먼트를 신고할까요?</h3>
        <p className="small muted">부적절한 내용이라면 선생님이 확인 후 가려 둘게요. 신고한 사람은 공개되지 않아요.</p>
        <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="이유 (선택)" />
        <div className="row gap"><button className="btn primary sm" onClick={report}>신고 보내기</button></div>
        {note && <p className="small">{note}</p>}
      </Modal>
    </>
  );
}

export default function TreeView() {
  const { revealed } = useEvent();
  const [data, setData] = useState<PubOrn[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { rpc<PubOrn[]>('public_ornaments').then((d) => setData(d || [])).catch((e) => setErr(errMsg(e))); }, [revealed]);
  return (
    <Page title="우리의 소원 트리" sub={revealed ? '오너먼트를 눌러 동료들의 마음을 열어 보세요. 좋아요 순위는 없어요. 마음만 남겨 주세요.' : `${openDay()} 아침에 자물쇠가 풀려요.`} eyebrow="OUR WISH TREE">
      {err && <div className="alert">{err}</div>}
      {!data ? <Loading /> : revealed ? <TreeExplorer data={data} /> : <div className="paper card-pad center"><Sealed /></div>}
    </Page>
  );
}
