import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase, rpc, useEvent, kindOf, KINDS, openDay, openDayEn } from '../lib';
import { useMe } from '../auth';
import Tree, { TreeItem } from '../components/Tree';
import { Countdown, Modal, Sealed } from '../components/UI';

type DecorRow = { ornament_id: string; kind: string; shape: string; color: string; finish: string; pattern: string; emoji: string; pos_x: number | null; pos_y: number | null; display_name: string | null; created_at: string };
type Stats = { students: number; participants: number; public_ornaments: number; sealed_letters: number; wishes: number };

export function useLiveTree() {
  const [rows, setRows] = useState<DecorRow[]>([]);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  useEffect(() => {
    let alive = true;
    const load = () => supabase.from('tree_decor').select('*').order('created_at').then(({ data, error }) => {
      if (!alive || error) return;
      const next = (data || []) as DecorRow[];
      setRows((prev) => {
        if (prev.length) {
          const known = new Set(prev.map((x) => x.ornament_id));
          const added = next.filter((x) => !known.has(x.ornament_id)).map((x) => x.ornament_id);
          if (added.length) {
            setFresh((s) => { const n = new Set(s); added.forEach((a) => n.add(a)); return n; });
            setTimeout(() => setFresh((s) => { const n = new Set(s); added.forEach((a) => n.delete(a)); return n; }), 4000);
          }
        }
        return next;
      });
    });
    load();
    // 실시간 연결이 끊겨도 트리가 계속 자라도록 15초마다 다시 확인해요
    const poll = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 15000);
    const ch = supabase.channel('tree-decor')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tree_decor' }, (p: any) => {
        if (p.eventType === 'DELETE') setRows((xs) => xs.filter((x) => x.ornament_id !== p.old.ornament_id));
        else {
          const r = p.new as DecorRow;
          setRows((xs) => (xs.some((x) => x.ornament_id === r.ornament_id) ? xs.map((x) => (x.ornament_id === r.ornament_id ? r : x)) : [...xs, r]));
          if (p.eventType === 'INSERT') {
            setFresh((s) => new Set(s).add(r.ornament_id));
            setTimeout(() => setFresh((s) => { const n = new Set(s); n.delete(r.ornament_id); return n; }), 4000);
          }
        }
      })
      .subscribe();
    return () => { alive = false; clearInterval(poll); supabase.removeChannel(ch); };
  }, []);
  return { rows, fresh };
}

export function useStats(revealedKey?: any) {
  const [s, setS] = useState<Stats | null>(null);
  useEffect(() => {
    const load = () => rpc<Stats[]>('public_stats').then((d) => setS(d?.[0] || null)).catch(() => {});
    load(); const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [revealedKey]);
  return s;
}

export default function Village() {
  const { me } = useMe();
  const { revealed } = useEvent();
  const nav = useNavigate();
  const { rows, fresh } = useLiveTree();
  const stats = useStats(revealed);
  const [pick, setPick] = useState<DecorRow | null>(null);
  const [greet, setGreet] = useState(false);
  const [sinceLast, setSinceLast] = useState(0);
  const [myIds, setMyIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!me) return;
    const k = `dear-greet-${me.rid}`;
    try { if (!localStorage.getItem(k)) { setGreet(true); localStorage.setItem(k, '1'); } } catch {}
    supabase.from('ornaments').select('id').then(({ data }) => setMyIds(new Set((data || []).map((d: any) => d.id))));
  }, [me]);

  // 매일 방문하는 재미: 지난 방문 이후 새로 달린 오너먼트
  useEffect(() => {
    if (!rows.length || !me) return;
    const k = `dear-visit-${me.rid}`;
    let last = 0;
    try { last = Number(localStorage.getItem(k) || 0); } catch {}
    if (last) setSinceLast(rows.filter((r) => Date.parse(r.created_at) > last && !myIds.has(r.ornament_id)).length);
    const t = setTimeout(() => { try { localStorage.setItem(k, String(Date.now())); } catch {} }, 4000);
    return () => clearTimeout(t);
  }, [rows.length, me, myIds]);

  const items: TreeItem[] = useMemo(() => rows.map((r) => ({
    id: r.ornament_id, shape: r.shape, color: r.color, finish: r.finish, pattern: r.pattern, emoji: r.emoji,
    pos_x: r.pos_x, pos_y: r.pos_y, name: r.display_name, locked: !revealed, fresh: fresh.has(r.ornament_id), mine: myIds.has(r.ornament_id),
  })), [rows, fresh, revealed, myIds]);

  const allWished = !!stats && stats.students > 0 && stats.wishes >= stats.students;
  const envelopes = Math.min(24, stats?.sealed_letters || 0);

  return (
    <main className="village">
      <section className="hero">
        <div className="eyebrow">CODEIT PRODUCT DESIGN · 12TH</div>
        {revealed ? (
          <>
            <div className="eyebrow gold">{openDayEn()}</div>
            <h1 className="serif hero-title">Dear, Our Christmas</h1>
            <p className="hero-sub">크리스마스에 우리가 남겨둔 마음이 도착했어요.</p>
          </>
        ) : (
          <>
            <h1 className="serif hero-title">Dear, Our Christmas</h1>
            <p className="hero-sub">우리의 마음이 모여, 하나의 크리스마스가 됩니다.</p>
            <div className="hero-mini">마음을 함께 여는 날까지</div>
            <Countdown />
            <p className="hero-note">크리스마스에 마음을 담고, {openDay()}에 함께 열어요.</p>
          </>
        )}
      </section>

      {greet && me && (
        <div className="greet paper" role="status">
          <p>안녕하세요, {me.name}님. 올해도 정말 고생 많았어요. 함께 열어볼 마음을 준비해 볼까요?</p>
          <button className="btn primary sm" onClick={() => setGreet(false)}>좋아요</button>
        </div>
      )}

      <section className="scene">
        <div className="scene-side left">
          <button className="obj" onClick={() => nav(revealed ? '/mailbox' : '/letters')}>
            <span className="mailbox" aria-hidden="true">
              <span className="mb-body" /><span className="mb-slot" /><span className="mb-flag" />
              {Array.from({ length: envelopes }, (_, i) => (
                <span key={i} className="mb-env" style={{ left: `${(i % 2 ? 50 : 8) + ((i * 37) % 30)}%`, bottom: `${Math.floor(i / 4) * 7}px`, transform: `rotate(${((i * 53) % 40) - 20}deg)` }} />
              ))}
            </span>
            <span className="obj-label">{revealed ? '나의 우편함' : '빨간 우체통'}</span>
            <span className="obj-sub">{revealed ? '나에게 도착한 마음' : '동료에게 편지 보내기'}</span>
          </button>
          <button className="obj" onClick={() => nav(revealed ? '/mailbox?f=santa' : '/santa')}>
            <span className="giftbox" aria-hidden="true"><span className="gb-lid" /><span className="gb-box" /><span className="gb-rib" /></span>
            <span className="obj-label">시크릿 산타</span>
            <span className="obj-sub">{revealed ? '누군가 준비한 선물' : '랜덤 응원 편지'}</span>
          </button>
        </div>

        <div className="scene-tree">
          <button className="star-hit" onClick={() => nav(revealed ? '/tree?k=together' : '/ornaments/together')} aria-label="트리 꼭대기의 별: 우리 모두의 소원" />
          <Tree
            items={items}
            starLit={allWished || revealed}
            onPick={(id) => {
              if (revealed) nav(`/tree?o=${id}`);
              else setPick(rows.find((r) => r.ornament_id === id) || null);
            }}
          />
          <div className="tree-cta">
            {revealed
              ? <Link className="btn primary" to="/tree">동료들의 오너먼트 열어보기</Link>
              : <Link className="btn primary" to="/ornaments">나의 크리스마스 마음 남기기</Link>}
          </div>
        </div>

        <div className="scene-side right">
          <button className="obj" onClick={() => nav('/future')}>
            <span className="sealedletter" aria-hidden="true"><span className="sl-env" /><span className="sl-wax" /></span>
            <span className="obj-label">미래의 나에게</span>
            <span className="obj-sub">{revealed ? '내가 나에게 보낸 편지' : '봉인된 편지'}</span>
          </button>
          <button className="obj" onClick={() => nav('/album')}>
            <span className="polaroids" aria-hidden="true"><span /><span /><span /></span>
            <span className="obj-label">The Moments We Shared</span>
            <span className="obj-sub">우리의 추억 앨범</span>
          </button>
        </div>
      </section>

      <section className="stats">
        {stats ? (
          <>
            <p className="stat-main">{stats.students}명 중 <b>{stats.participants}명</b>이 마음을 남겼어요</p>
            <div className="stat-row">
              <span>트리에 달린 오너먼트 <b>{stats.public_ornaments}</b></span>
              <span>봉인된 편지 <b>{stats.sealed_letters}</b></span>
              {!revealed && <span>소원을 남긴 동료 <b>{stats.wishes}</b> / {stats.students}</span>}
            </div>
            {!revealed && !allWished && <p className="muted small">모두가 소원을 남기면 트리 꼭대기의 별이 밝게 빛나요.</p>}
            {!revealed && allWished && <p className="gold small">34명 모두의 소원이 모였어요. 별에 불이 켜졌어요 ✨</p>}
            {sinceLast > 0 && <p className="new-since">지난 방문 이후 새로운 오너먼트 {sinceLast}개가 달렸어요.</p>}
          </>
        ) : <p className="muted small">참여 현황을 불러오는 중이에요…</p>}
      </section>

      {revealed && (
        <section className="xmas-cards">
          <Link to="/tree" className="xcard"><b>우리의 소원 트리</b><span>동료들의 오너먼트 열어보기</span></Link>
          <Link to="/mailbox" className="xcard"><b>나의 우편함</b><span>나에게 도착한 마음</span></Link>
          <Link to="/mailbox?f=santa" className="xcard"><b>시크릿 산타</b><span>누군가 준비한 선물</span></Link>
          <Link to="/future" className="xcard"><b>미래의 나에게</b><span>내가 나에게 보낸 편지</span></Link>
          <Link to="/album" className="xcard"><b>우리의 추억 앨범</b><span>The Moments We Shared</span></Link>
          <Link to="/finale" className="xcard"><b>마지막 페이지</b><span>Merry Christmas, PD 12기</span></Link>
        </section>
      )}
      <p className="closing serif">우리의 겨울이, 누군가에게는 오래 기억될 따뜻한 계절이기를.</p>

      <Modal open={!!pick} onClose={() => setPick(null)} label="봉인된 오너먼트">
        {pick && (
          <div className="center">
            <div className="eyebrow dark">{kindOf(pick.kind).title}</div>
            {pick.display_name && <p className="small">{pick.display_name}님의 오너먼트</p>}
            <Sealed />
          </div>
        )}
      </Modal>
    </main>
  );
}

export { KINDS };
