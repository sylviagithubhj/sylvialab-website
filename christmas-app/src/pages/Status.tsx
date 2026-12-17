import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, KINDS } from '../lib';
import { Page, Loading } from '../components/UI';

export function Status() {
  const [s, setS] = useState<any>(null);
  useEffect(() => {
    (async () => {
      const [o, l, sl, fl] = await Promise.all([
        supabase.from('ornaments').select('kind,status'),
        supabase.from('letters').select('id').eq('status', 'sealed'),
        supabase.from('santa_letters').select('status').maybeSingle(),
        supabase.from('future_letters').select('status').maybeSingle(),
      ]);
      const done = new Set((o.data || []).filter((x: any) => x.status === 'done').map((x: any) => x.kind));
      setS({ done, letters: (l.data || []).length, santa: sl.data?.status === 'sealed', future: fl.data?.status === 'sealed' });
    })();
  }, []);
  if (!s) return <Page title="나의 크리스마스 준비 현황"><Loading /></Page>;
  const items: [string, boolean, boolean, string][] = [
    ['나의 소원 작성', s.done.has('wish'), true, '/ornaments/wish'],
    ['시크릿 산타 편지 작성', s.santa, true, '/santa'],
    ['나에게 칭찬 작성', s.done.has('praise'), false, '/ornaments/praise'],
    ['기억에 남는 순간 작성', s.done.has('moment'), false, '/ornaments/moment'],
    ['올해에 두고 갈 것 작성', s.done.has('leave'), false, '/ornaments/leave'],
    ['우리 모두의 소원 작성', s.done.has('together'), false, '/ornaments/together'],
    [`동료에게 자유 편지 보내기${s.letters ? ` (${s.letters}통 봉인)` : ''}`, s.letters > 0, false, '/letters'],
    ['미래의 나에게 편지 쓰기', s.future, false, '/future'],
  ];
  const fun = KINDS.filter((k) => !k.core && s.done.has(k.id)).length;
  return (
    <Page title="나의 크리스마스 준비 현황" sub="꼭 필요한 건 두 가지뿐이에요. 나머지는 마음이 갈 때 천천히 채워도 괜찮아요." eyebrow="MY CHECKLIST">
      <ul className="checklist paper card-pad">
        {items.map(([label, ok, req, to]) => (
          <li key={label} className={ok ? 'ok' : ''}>
            <span className="check" aria-hidden="true">{ok ? '✓' : ''}</span>
            <Link to={to}>{label}</Link>
            <span className={`tag ${req ? 'req' : ''}`}>{req ? '필수' : '선택'}</span>
          </li>
        ))}
        <li className={fun ? 'ok' : ''}><span className="check" aria-hidden="true">{fun ? '✓' : ''}</span><Link to="/ornaments">가볍게 하나 더 ({fun}개)</Link><span className="tag">선택</span></li>
      </ul>
    </Page>
  );
}

export function Finale() {
  return (
    <main className="finale">
      <div className="finale-inner">
        <p className="serif finale-text">
          2026년, 우리가 함께했던 모든 순간을 기억하며.<br /><br />
          2027년에는 각자의 자리에서 더 빛나는 사람이 되기를.<br /><br />
          Merry Christmas, PD 12기.
        </p>
        <Link className="btn ghost" to="/">크리스마스 마을로 돌아가기</Link>
      </div>
    </main>
  );
}
