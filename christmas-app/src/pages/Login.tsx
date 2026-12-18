import React, { useState } from 'react';
import { supabase, configured, errMsg } from '../lib';
import { useMe } from '../auth';
import { Snow } from '../components/UI';

export default function Login() {
  const { refresh } = useMe();
  const [mode, setMode] = useState<'join' | 'login'>('join');
  const [name, setName] = useState('');
  const [classCode, setClassCode] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const finish = async () => {
    const me = await refresh();
    if (!me) throw new Error('들어가지 못했어요. 잠시 뒤 다시 시도해 주세요.');
  };

  const join = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    const em = email.trim().toLowerCase(); const cc = classCode.trim().toUpperCase();
    try {
      if (pw.length < 6) throw new Error('비밀번호는 6자 이상으로 정해 주세요.');
      const { data: st, error: je } = await supabase.rpc('join_check', { p_name: name.trim(), p_class_code: cc });
      if (je) throw je;
      if (st === 'bad_code') throw new Error('반 코드가 맞지 않아요. 선생님이 알려 준 코드를 다시 확인해 주세요.');
      if (st === 'no_name') throw new Error('명단에 없는 이름이에요. 선생님께 받은 명단의 이름 그대로 적어 주세요.');
      if (st === 'taken') throw new Error('이 이름은 이미 다른 계정과 연결되어 있어요. 전에 들어온 적이 있다면 “다시 들어와요”로, 아니라면 선생님께 말씀해 주세요.');
      const su = await supabase.auth.signUp({ email: em, password: pw });
      if (su.error) {
        if (!/registered|exists/i.test(su.error.message)) throw su.error;
        const si = await supabase.auth.signInWithPassword({ email: em, password: pw });
        if (si.error) throw new Error('이미 가입된 이메일인데 비밀번호가 달라요. 처음 정한 비밀번호를 넣거나 다른 이메일을 써 주세요.');
      } else if (!su.data.session) {
        throw new Error('관리 설정에서 “Confirm email”을 꺼야 들어올 수 있어요. 선생님께 알려 주세요.');
      }
      const { error: ce } = await supabase.rpc('claim_by_name', { p_name: name.trim(), p_class_code: cc });
      if (ce) { await supabase.auth.signOut(); throw ce; }
      await finish();
    } catch (e: any) { setErr(errMsg(e)); }
    setBusy(false);
  };

  const login = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: pw });
      if (error) throw new Error('이메일이나 비밀번호가 맞지 않아요.');
      const { data, error: ce } = await supabase.rpc('claim_profile', { p_code: pw });
      if (ce || !data?.length) {
        await supabase.auth.signOut();
        throw new Error('아직 이름과 연결되지 않은 계정이에요. “처음 들어와요”에서 이름과 반 코드를 함께 넣어 주세요.');
      }
      await finish();
    } catch (e: any) { setErr(errMsg(e)); }
    setBusy(false);
  };

  return (
    <div className="login-wrap">
      <Snow />
      <div className="login-card paper">
        <div className="eyebrow dark">CODEIT PRODUCT DESIGN · 12TH</div>
        <h1 className="serif login-title">Dear, Our Christmas</h1>
        <p className="login-sub">우리의 마음이 모여, 하나의 크리스마스가 됩니다.</p>
        {!configured && <div className="alert">아직 Supabase 연결 정보가 없어요. <b>config.js</b> 파일에 주소와 키를 넣어 주세요.</div>}
        <div className="chips seg" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'join'} className={`chip ${mode === 'join' ? 'on' : ''}`} onClick={() => { setMode('join'); setErr(''); }}>처음 들어와요</button>
          <button type="button" role="tab" aria-selected={mode === 'login'} className={`chip ${mode === 'login' ? 'on' : ''}`} onClick={() => { setMode('login'); setErr(''); }}>다시 들어와요</button>
        </div>
        {mode === 'join' ? (
          <form onSubmit={join} className="stack">
            <label className="field"><span className="label">내 이름</span>
              <input required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 김민지" /></label>
            <label className="field"><span className="label">반 코드</span>
              <input required value={classCode} onChange={(e) => setClassCode(e.target.value.toUpperCase())} placeholder="선생님이 단톡방에 올린 코드" autoCapitalize="characters" /></label>
            <label className="field"><span className="label">내 이메일</span>
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="자주 쓰는 이메일 아무거나" /></label>
            <label className="field"><span className="label">비밀번호 정하기 <span className="muted">(6자 이상)</span></span>
              <input type="password" required minLength={6} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
            <button className="btn primary" disabled={busy}>{busy ? '확인하는 중…' : '크리스마스 마을로 들어가기'}</button>
            <p className="tiny muted">다음부터는 이 이메일과 비밀번호로 들어와요. 메일은 보내지 않아요.</p>
          </form>
        ) : (
          <form onSubmit={login} className="stack">
            <label className="field"><span className="label">내 이메일</span>
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label className="field"><span className="label">비밀번호</span>
              <input type="password" required autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
            <button className="btn primary" disabled={busy}>{busy ? '확인하는 중…' : '크리스마스 마을로 들어가기'}</button>
            <p className="tiny muted">비밀번호가 기억나지 않으면 선생님께 말씀해 주세요. 연결을 풀어 주시면 새로 들어올 수 있어요.</p>
          </form>
        )}
        {err && <div className="alert" role="alert">{err}</div>}
      </div>
    </div>
  );
}
