import React, { useEffect, useRef, useState } from 'react';
import { supabase, rpc, errMsg, useEvent, kindOf, KINDS, downloadBlob, saveNodeAsImage, loadEvent } from '../lib';
import { Page, Loading } from '../components/UI';
import { TreeExplorer, PubOrn, OrnamentCard } from './TreeView';
import { LetterSheet, Envelope } from '../components/Letter';

type Over = { roster_id: string; name: string; email: string; role: string; access_code: string; joined: boolean; wish_done: boolean; santa_done: boolean; has_assignment: boolean; note: string };
const TABS = [['roster', '명단'], ['progress', '참여 현황'], ['santa', '시크릿 산타'], ['letter', '강사님 편지'], ['settings', '반 코드·공개 설정'], ['reports', '신고'], ['preview', '미리보기·내보내기']] as const;

export default function Admin() {
  const [tab, setTab] = useState<string>('roster');
  const [over, setOver] = useState<Over[] | null>(null);
  const [err, setErr] = useState('');
  const load = () => rpc<Over[]>('admin_overview').then(setOver).catch((e) => setErr(errMsg(e)));
  useEffect(() => { load(); }, []);
  return (
    <Page title="관리자 페이지" sub="학생들의 개인 편지 내용은 여기서도 볼 수 없어요. 참여 현황과 집계만 보여요." eyebrow="FOR INSTRUCTOR">
      <div className="chips tabs" role="tablist">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {err && <div className="alert">{err}</div>}
      {!over ? <Loading /> : (
        <div className="admin-panel paper card-pad">
          {tab === 'roster' && <Roster over={over} reload={load} />}
          {tab === 'progress' && <Progress over={over} />}
          {tab === 'santa' && <SantaAdmin reload={load} />}
          {tab === 'letter' && <InstructorLetter over={over} />}
          {tab === 'settings' && <Settings />}
          {tab === 'reports' && <Reports />}
          {tab === 'preview' && <Preview />}
        </div>
      )}
    </Page>
  );
}

// 한 줄에 이름 하나. 쉼표 뒤에 이메일(선택), 그 뒤에 "관리자"(선택)를 붙일 수 있어요.
function parseCsv(text: string) {
  return text.replace(/^\ufeff/, '').split(/\r?\n/).map((l) => l.split(/[,\t]/).map((c) => c.trim().replace(/^"|"$/g, '')))
    .filter((r) => r[0] && !/^(이름|name)$/i.test(r[0]))
    .map(([name, b, c]) => {
      const email = b && b.includes('@') ? b.toLowerCase() : null;
      const roleCell = email ? c : b;
      return { name, email, role: /admin|관리|강사/i.test(roleCell || '') ? 'admin' : 'student' };
    });
}

function Roster({ over, reload }: { over: Over[]; reload: () => void }) {
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [role, setRole] = useState('student');
  const [msg, setMsg] = useState(''); const fileRef = useRef<HTMLInputElement>(null);
  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg('');
    const { error } = await supabase.from('roster').insert({ name: name.trim(), role });
    if (error) setMsg(error.message.includes('duplicate') ? '이미 등록된 이메일이에요.' : errMsg(error)); else { setName(''); setEmail(''); reload(); }
  };
  const [paste, setPaste] = useState('');
  const upload = async (f: File | string) => {
    const rows = parseCsv(typeof f === 'string' ? f : await f.text());
    if (!rows.length) return setMsg('읽을 수 있는 이름이 없어요. 한 줄에 이름 하나씩 적어 주세요.');
    const known = new Set(over.map((o) => o.name.replace(/\s/g, '')));
    const fresh = rows.filter((r) => !known.has(r.name.replace(/\s/g, '')));
    if (!fresh.length) return setMsg('이미 모두 등록된 이름이에요.');
    const { error } = await supabase.from('roster').insert(fresh);
    setMsg(error ? errMsg(error) : `${fresh.length}명을 등록했어요.${rows.length > fresh.length ? ` (이미 있는 이름 ${rows.length - fresh.length}명은 건너뛰었어요)` : ''}`); reload();
  };
  const unlink = async (o: Over) => {
    if (!confirm(`${o.name}님의 계정 연결을 풀까요? 작성한 내용은 그대로 남고, 본인이 “처음 들어와요”로 다시 연결하면 이어서 쓸 수 있어요.`)) return;
    try { await rpc('admin_unlink', { p_roster: o.roster_id }); setMsg(`${o.name}님의 연결을 풀었어요.`); } catch (e) { setMsg(errMsg(e)); }
    reload();
  };
  const rename = async (id: string, n: string) => { if (n.trim()) await supabase.from('roster').update({ name: n.trim() }).eq('id', id); };
  const remove = async (o: Over) => {
    if (!confirm(`${o.name}님을 명단에서 지울까요? 편지나 오너먼트, 산타 짝이 있는 사람은 편지를 지키기 위해 지울 수 없어요. 로그인 문제라면 “연결 풀기”를 써 주세요.`)) return;
    const { error } = await supabase.from('roster').delete().eq('id', o.roster_id);
    if (error) setMsg(errMsg(error)); reload();
  };
  const students = over.filter((o) => o.role === 'student');
  return (
    <div className="stack">
      <h3>학생 명단 ({students.length}명)</h3>
      <form onSubmit={add} className="row gap wrap">
        <input required placeholder="이름" value={name} onChange={(e) => setName(e.target.value)} aria-label="이름" />
        <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="역할"><option value="student">학생</option><option value="admin">관리자</option></select>
        <button className="btn primary sm">추가</button>
        <button type="button" className="btn ghost sm" onClick={() => fileRef.current?.click()}>CSV 일괄 업로드</button>
        <input ref={fileRef} type="file" accept=".csv,.txt,.tsv" hidden onChange={(e) => { e.target.files?.[0] && upload(e.target.files[0]); e.target.value = ''; }} />
      </form>
      <label className="field"><span className="label">여러 명 한 번에 넣기</span>
        <textarea rows={5} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'한 줄에 이름 하나씩 붙여 넣어 주세요\n김민지\n이서준'} /></label>
      <div className="row gap"><button type="button" className="btn primary sm" disabled={!paste.trim()} onClick={async () => { await upload(paste); setPaste(''); }}>붙여 넣은 이름 모두 등록</button></div>
      <p className="hint">학생은 자기 이름과 반 코드(공개 설정 탭)로 처음 들어오고, 그때 정한 이메일·비밀번호로 다시 들어와요. 여러 명은 한 줄에 이름 하나씩 적은 .csv 또는 .txt 파일로 올리면 돼요. 띄어쓰기는 달라도 같은 이름으로 알아봐요.</p>
      {msg && <p className="small">{msg}</p>}

      <div className="table-wrap">
        <table className="tbl">
          <thead><tr><th>이름</th><th>역할</th><th>계정 연결</th><th></th></tr></thead>
          <tbody>
            {over.map((o) => (
              <tr key={o.roster_id}>
                <td><input className="cell" defaultValue={o.name} onBlur={(e) => rename(o.roster_id, e.target.value)} aria-label={`${o.name} 이름 수정`} /></td>
                <td>{o.role === 'admin' ? '관리자' : '학생'}</td>
                <td>{o.joined ? <>연결됨 {o.role !== 'admin' && <button className="link small" onClick={() => unlink(o)}>연결 풀기</button>}</> : <span className="muted small">아직 안 들어옴</span>}</td>
                <td><button className="link small" onClick={() => remove(o)}>삭제</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Progress({ over }: { over: Over[] }) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  useEffect(() => { rpc<any[]>('admin_counts').then((d) => setCounts(Object.fromEntries((d || []).map((r) => [r.label, r.value])))).catch(() => {}); }, []);
  const st = over.filter((o) => o.role === 'student');
  const joined = st.filter((o) => o.joined).length, wish = st.filter((o) => o.wish_done).length, santa = st.filter((o) => o.santa_done).length;
  const pct = (n: number) => (st.length ? Math.round((n / st.length) * 100) : 0);
  return (
    <div className="stack">
      <div className="kpis">
        <div><b>{joined}/{st.length}</b><span>접속한 학생 ({pct(joined)}%)</span></div>
        <div><b>{wish}/{st.length}</b><span>소원 작성 ({pct(wish)}%)</span></div>
        <div><b>{santa}/{st.length}</b><span>산타 편지 봉인 ({pct(santa)}%)</span></div>
        <div><b>{counts.letters_sealed || 0}</b><span>봉인된 동료 편지</span></div>
        <div><b>{counts.future_sealed || 0}</b><span>미래의 나에게</span></div>
        <div><b>{counts.album_posts || 0}</b><span>앨범 추억</span></div>
      </div>
      <h3>오너먼트 유형별 작성 수</h3>
      <div className="chips">{KINDS.map((k) => <span key={k.id} className="chip static">{k.title} {counts['ornament:' + k.id] || 0}</span>)}</div>
      <h3>학생별 필수 항목</h3>
      <div className="table-wrap">
        <table className="tbl">
          <thead><tr><th>이름</th><th>접속</th><th>나의 소원</th><th>시크릿 산타</th></tr></thead>
          <tbody>{st.map((o) => <tr key={o.roster_id}><td>{o.name}</td><td>{o.joined ? '✓' : '—'}</td><td>{o.wish_done ? '✓' : '—'}</td><td>{o.santa_done ? '✓' : o.has_assignment ? '미작성' : '배정 전'}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

function SantaAdmin({ reload }: { reload: () => void }) {
  const [check, setCheck] = useState<any>(null); const [msg, setMsg] = useState('');
  const loadCheck = () => rpc<any[]>('admin_santa_check').then((d) => setCheck(d?.[0])).catch((e) => setMsg(errMsg(e)));
  useEffect(() => { loadCheck(); }, []);
  const assign = async (force = false) => {
    if (!force && !confirm('지금 명단으로 시크릿 산타를 배정할까요? 학생 명단을 먼저 확정해 주세요.')) return;
    try { const n = await rpc<number>('admin_assign_santa', { p_force: force }); setMsg(`${n}명의 산타 짝을 배정했어요.`); loadCheck(); reload(); }
    catch (e: any) {
      setMsg(errMsg(e));
    }
  };
  const ok = check && check.students > 1 && check.givers === check.students && check.unique_receivers === check.students && check.self_assigned === 0 && check.unassigned === 0;
  return (
    <div className="stack">
      <p>강사님을 포함한 모든 사람이 정확히 한 명에게 보내고 한 명에게 받도록, 무작위 순서로 한 바퀴 원을 만들어 배정해요. 자기 자신에게 배정되는 일은 없어요.</p>
      <div className="row gap"><button className="btn primary sm" onClick={() => assign()}>시크릿 산타 배정하기</button></div>
      {msg && <p className="small">{msg}</p>}
      {check && (
        <div className="stack">
          <h3>배정 검증 {ok ? <span className="ok-badge">이상 없음</span> : check.givers ? <span className="warn-badge">확인 필요</span> : null}</h3>
          <ul className="plain">
            <li>참여 {check.students}명 (강사님 포함) · 보내는 사람 {check.givers}명 · 받는 사람 {check.unique_receivers}명</li>
            <li>자기 자신에게 배정 {check.self_assigned}건 · 배정에서 빠진 학생 {check.unassigned}명{check.unassigned ? ' (명단이 바뀌었다면 다시 배정해 주세요)' : ''}</li>
          </ul>
          <h3>아직 산타 편지를 받지 못할 예정인 학생 ({check.waiting_receivers?.length || 0}명)</h3>
          <p className="hint">이 학생들의 산타가 아직 편지를 봉인하지 않았어요. 누가 산타인지는 보이지 않으니, 전체 공지로 독려해 주세요.</p>
          <div className="chips">{(check.waiting_receivers || []).map((n: string) => <span key={n} className="chip static">{n}</span>)}</div>
        </div>
      )}
    </div>
  );
}

function InstructorLetter({ over }: { over: Over[] }) {
  const [common, setCommon] = useState<string | null>(null); const [msg, setMsg] = useState('');
  useEffect(() => { supabase.from('instructor_letter').select('content').single().then(({ data }) => setCommon((data as any)?.content || '')); }, []);
  const saveCommon = async () => { const { error } = await supabase.from('instructor_letter').update({ content: common, updated_at: new Date().toISOString() }).eq('id', 1); setMsg(error ? errMsg(error) : '공통 편지를 저장했어요.'); };
  const saveNote = async (rid: string, note: string) => { await supabase.from('instructor_notes').upsert({ roster_id: rid, note, updated_at: new Date().toISOString() }); };
  if (common === null) return <Loading />;
  return (
    <div className="stack">
      <p>공개일 아침, 모든 학생의 우편함 맨 앞에 “강사님의 특별한 선물”로 도착해요. 학생별 한두 문장은 공통 편지 위에 먼저 보여요.</p>
      <label className="field"><span className="label">모두에게 보내는 편지</span>
        <textarea rows={8} maxLength={3000} value={common} onChange={(e) => setCommon(e.target.value)} placeholder="여러분이 만든 디자인도 기억에 남겠지만, 저는 여러분이 조금씩 달라지는 모습이 더 오래 기억에 남을 것 같아요…" /></label>
      <div className="row gap"><button className="btn primary sm" onClick={saveCommon}>저장</button>{msg && <span className="small">{msg}</span>}</div>
      <h3>학생별 한두 문장 <span className="muted small">— 칸을 벗어나면 자동 저장돼요</span></h3>
      <div className="notes">
        {over.filter((o) => o.role === 'student').map((o) => (
          <label key={o.roster_id} className="field"><span className="label">{o.name}</span>
            <textarea rows={2} maxLength={600} defaultValue={o.note} onBlur={(e) => saveNote(o.roster_id, e.target.value)} placeholder="지난 6개월 동안 발견한 이 학생의 좋은 점" /></label>
        ))}
      </div>
    </div>
  );
}

function ClassCode() {
  const [code, setCode] = useState('');
  const [custom, setCustom] = useState('');
  useEffect(() => { rpc<string>('admin_class_code').then(setCode).catch(() => {}); }, []);
  const change = async (v: string) => { const c = await rpc<string>('admin_set_class_code', { p_code: v }); setCode(c); setCustom(''); };
  return (
    <div className="stack">
      <h3>반 코드</h3>
      <p>학생들이 처음 들어올 때 이름과 함께 넣는 코드예요. 단톡방에 한 번만 올려 주세요.</p>
      <div className="classcode mono">{code || '…'}</div>
      <div className="row gap wrap">
        <input value={custom} onChange={(e) => setCustom(e.target.value.toUpperCase())} placeholder="직접 정하기 (4자 이상)" aria-label="반 코드 직접 정하기" style={{ maxWidth: 220 }} />
        <button className="btn ghost sm" disabled={custom.trim().length < 4} onClick={() => change(custom)}>이 코드로 바꾸기</button>
        <button className="btn ghost sm" onClick={() => change('')}>새 코드 만들기</button>
      </div>
      <p className="hint">코드를 바꿔도 이미 들어온 학생에게는 영향이 없어요.</p>
    </div>
  );
}

function Settings() {
  const { revealAt, revealed } = useEvent();
  const kst = new Date(revealAt + 9 * 3600e3).toISOString().slice(0, 16);
  const [v, setV] = useState(kst); const [msg, setMsg] = useState('');
  useEffect(() => setV(kst), [revealAt]);
  const save = async () => {
    const at = new Date(v + ':00+09:00').getTime();
    if (!revealed && at < revealAt && !confirm(`공개 시각을 ${v.replace('T', ' ')}(으)로 앞당길까요? 그 시각이 되면 모든 편지가 열리고 다시 쓸 수 없어요.`)) return;
    try { await rpc('admin_set_reveal', { p_at: new Date(v + ':00+09:00').toISOString() }); await loadEvent(); setMsg('공개 시각을 바꿨어요.'); }
    catch (e) { setMsg(errMsg(e)); }
  };
  return (
    <div className="stack">
      <ClassCode />
      <h3>공개 시각</h3>
      <p>지금 상태: <b>{revealed ? '공개됨 (타임캡슐 잠김)' : '공개 전 (작성 기간)'}</b></p>
      <label className="field"><span className="label">공개 시각 (한국 시간)</span><input type="datetime-local" value={v} onChange={(e) => setV(e.target.value)} /></label>
      <div className="row gap"><button className="btn primary sm" onClick={save}>저장</button>{msg && <span className="small">{msg}</span>}</div>
      <p className="hint">공개 여부는 학생 기기 시계가 아니라 데이터베이스 시간으로 판단해요. 공개 시각이 지나면 모든 작성·수정이 서버에서 막혀요. 실수로 바로 열리지 않도록 이미 지난 시각으로는 바꿀 수 없어요.</p>
    </div>
  );
}

function Reports() {
  const [rows, setRows] = useState<any[] | null>(null);
  const load = () => rpc<any[]>('admin_reports').then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); }, []);
  const hide = async (r: any, h: boolean) => { await rpc('admin_set_hidden', { p_type: r.target_type, p_id: r.target_id, p_hidden: h }); load(); };
  if (!rows) return <Loading />;
  if (!rows.length) return <p className="muted">접수된 신고가 없어요.</p>;
  return (
    <div className="stack">
      {rows.map((r) => (
        <div key={r.id} className={`report ${r.resolved ? 'done' : ''}`}>
          <div className="small muted">{r.target_type === 'ornament' ? '오너먼트' : '앨범'} · {new Date(r.created_at).toLocaleString('ko-KR')}{r.resolved ? ' · 처리됨' : ''}</div>
          {r.reason && <div>신고 이유: {r.reason}</div>}
          {r.preview && <div className="quote">{r.preview}</div>}
          <div className="row gap">{r.hidden ? <button className="btn ghost sm" onClick={() => hide(r, false)}>다시 보이기</button> : <button className="btn primary sm" onClick={() => hide(r, true)}>숨기기</button>}</div>
        </div>
      ))}
    </div>
  );
}

const SAMPLE: PubOrn[] = [
  ['wish', 'red', 'round', '첫 월급으로 부모님께 저녁 사 드리기', '샘플 학생 A'],
  ['praise', 'gold', 'star', '발표를 피하지 않게 됐다.', null],
  ['moment', 'pink', 'heart', '팀원들이랑 밤늦게 웃었던 그날', '샘플 학생 B'],
  ['leave', 'blue', 'snowflake', '남과 비교하기', null],
  ['together', 'gold', 'star', '우리 모두 각자의 속도로 원하는 곳에 도착하기', '샘플 학생 C'],
  ['meme', 'silver', 'gift', '일단 피그마 켜고 생각해 보자', null],
].map(([kind, color, shape, content, name], i) => ({ id: 'sample-' + i, kind: kind as string, color: color as string, shape: shape as string, finish: i % 2 ? 'glitter' : 'glass', pattern: ['simple', 'dot', 'stripe', 'snow', 'check', 'simple'][i], emoji: '', pos_x: null, pos_y: null, author_name: name as string | null, content: content as string, photo_count: 0, hearted: false, is_mine: false }));

function Preview() {
  const { revealed } = useEvent();
  const treeRef = useRef<HTMLDivElement>(null);
  const [real, setReal] = useState<PubOrn[] | null>(null);
  useEffect(() => { if (revealed) rpc<PubOrn[]>('public_ornaments').then(setReal).catch(() => {}); }, [revealed]);
  const exportCsv = () => {
    if (!real) return;
    const esc = (s: string) => `"${String(s ?? '').replace(/"/g, '""')}"`;
    const csv = '﻿유형,작성자,내용\n' + real.map((o) => [kindOf(o.kind).title, o.author_name || '익명', o.content || ''].map(esc).join(',')).join('\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), '우리의-소원-트리.csv');
  };
  const look = { paper: 'ivory', theme: 'vintage', envelope: 'gold', stamp: 'star', wax: 'gold', stickers: ['⭐'] };
  return (
    <div className="stack">
      <h3>공개 화면 미리보기 <span className="muted small">— 실제 학생 글이 아닌 샘플이에요</span></h3>
      <div className="dark-box"><TreeExplorer data={SAMPLE} sample /></div>
      <div className="row gap wrap">
        <div style={{ maxWidth: 380 }}><OrnamentCard o={SAMPLE[0]} sample /></div>
        <div style={{ maxWidth: 420, flex: 1 }}><Envelope look={look} to="샘플 학생" sealed={false} /><LetterSheet look={look} to="샘플 학생" from="강사 희주" type="instructor" content="이곳에 강사님의 편지가 이렇게 보여요." /></div>
      </div>
      <h3>공개 가능한 오너먼트 내보내기</h3>
      {revealed ? (
        <>
          <div className="row gap"><button className="btn primary sm" onClick={exportCsv}>CSV로 내보내기</button><button className="btn ghost sm" onClick={() => saveNodeAsImage(treeRef.current, '우리의-소원-트리.png')}>트리 이미지로 저장</button></div>
          <div ref={treeRef} className="dark-box">{real && <TreeExplorer data={real} sample />}</div>
        </>
      ) : <p className="muted">공개일 이후에 공개 설정된 오너먼트만 내보낼 수 있어요.</p>}
    </div>
  );
}
