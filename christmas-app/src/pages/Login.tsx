import React, { useState } from 'react';
import { supabase, CONFIG, configured, errMsg } from '../lib';
import { useMe } from '../auth';
import { Snow } from '../components/UI';

export default function Login() {
  const { refresh } = useMe();
  const [mode, setMode] = useState<'code' | 'otp'>('code');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const claim = async (c: string | null) => {
    const { data, error } = await supabase.rpc('claim_profile', { p_code: c });
    if (error || !data?.length) { await supabase.auth.signOut(); throw new Error(errMsg(error || '입장하지 못했어요. 이메일과 코드를 다시 확인해 주세요.')); }
    const me = await refresh(c ?? undefined);
    if (!me) throw new Error('입장하지 못했어요. 잠시 뒤 다시 시도해 주세요.');
  };

  const codeLogin = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    const em = email.trim().toLowerCase(); const c = code.trim().toUpperCase();
    try {
      const { data: valid, error: ve } = await supabase.rpc('check_access', { p_email: em, p_code: c });
      if (ve) throw ve;
      if (!valid) throw new Error('이메일이나 입장 코드가 맞지 않아요. 선생님께 받은 코드를 다시 확인해 주세요.');
      let { error } = await supabase.auth.signInWithPassword({ email: em, password: c });
      if (error) {
        const su = await supabase.auth.signUp({ email: em, password: c });
        if (su.error) {
          if (/registered|exists/i.test(su.error.message)) throw new Error('이 이메일로 이미 다른 계정이 만들어져 있어요. 선생님께 계정 초기화를 요청해 주세요.');
          throw su.error;
        }
        if (!su.data.session) throw new Error('관리 설정에서 “Confirm email”을 꺼야 입장 코드로 들어올 수 있어요. 선생님께 알려 주세요.');
      }
      await claim(c);
    } catch (e: any) { setErr(errMsg(e)); }
    setBusy(false);
  };

  const sendOtp = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } });
    setBusy(false);
    if (error) setErr(/rate/i.test(error.message) ? '지금은 메일을 보낼 수 없어요. 잠시 뒤 다시 시도하거나 입장 코드로 들어와 주세요.' : errMsg(error));
    else setOtpSent(true);
  };
  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: otp.trim(), type: 'email' });
      if (error) throw new Error('인증코드가 맞지 않거나 만료되었어요.');
      await claim(null);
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
        {mode === 'code' ? (
          <form onSubmit={codeLogin} className="stack">
            <label className="field"><span className="label">등록된 이메일</span>
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" /></label>
            <label className="field"><span className="label">개인 입장 코드</span>
              <input required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="선생님께 받은 8자리 코드" autoCapitalize="characters" autoComplete="one-time-code" maxLength={12} /></label>
            <button className="btn primary" disabled={busy}>{busy ? '확인하는 중…' : '크리스마스 마을로 들어가기'}</button>
          </form>
        ) : !otpSent ? (
          <form onSubmit={sendOtp} className="stack">
            <label className="field"><span className="label">등록된 이메일</span>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" /></label>
            <button className="btn primary" disabled={busy}>{busy ? '보내는 중…' : '인증코드 받기'}</button>
          </form>
        ) : (
          <form onSubmit={verifyOtp} className="stack">
            <p className="small">{email} 으로 보낸 6자리 인증코드를 입력해 주세요. 메일 속 링크를 눌러도 들어올 수 있어요.</p>
            <label className="field"><span className="label">인증코드</span>
              <input required inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={(e) => setOtp(e.target.value)} maxLength={8} /></label>
            <button className="btn primary" disabled={busy}>{busy ? '확인하는 중…' : '들어가기'}</button>
            <button type="button" className="link" onClick={() => setOtpSent(false)}>이메일 다시 입력하기</button>
          </form>
        )}
        {err && <div className="alert" role="alert">{err}</div>}
        {CONFIG.emailOtp && (
          <button className="link center-block" onClick={() => { setMode(mode === 'code' ? 'otp' : 'code'); setErr(''); }}>
            {mode === 'code' ? '이메일 인증코드로 들어가기' : '입장 코드로 들어가기'}
          </button>
        )}
        <p className="tiny muted">이름만 골라서는 다른 사람의 공간에 들어갈 수 없어요. 코드는 나만 알고 있어 주세요.</p>
      </div>
    </div>
  );
}
