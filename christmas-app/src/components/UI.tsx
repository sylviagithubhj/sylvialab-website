import React, { useEffect, useRef } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { prefersReducedMotion, splitLeft, pad, useEvent, openDay } from '../lib';
import { useMe } from '../auth';

export function Snow({ count = 70 }: { count?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const cv = ref.current!; const ctx = cv.getContext('2d')!;
    let w = 0, h = 0, raf = 0;
    const resize = () => { w = cv.width = innerWidth * devicePixelRatio; h = cv.height = innerHeight * devicePixelRatio; };
    resize(); addEventListener('resize', resize);
    const flakes = Array.from({ length: count }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.8, s: 0.15 + Math.random() * 0.45, o: Math.random() * 6.28 }));
    const loop = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,250,240,.75)';
      for (const f of flakes) {
        f.y += f.s / 900; if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
        const x = (f.x + Math.sin(t / 2400 + f.o) * 0.01) * w;
        ctx.beginPath(); ctx.arc(x, f.y * h, f.r * devicePixelRatio, 0, 6.28); ctx.fill();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); };
  }, [count]);
  return <canvas ref={ref} className="snow" aria-hidden="true" />;
}

export function Modal({ open, onClose, children, label, wide }: { open: boolean; onClose: () => void; children: React.ReactNode; label: string; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', k); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-back" onClick={onClose}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>
        <button className="modal-x" onClick={onClose} aria-label="닫기">×</button>
        {children}
      </div>
    </div>
  );
}

export function TopBar() {
  const { me, signOut } = useMe();
  const { revealed } = useEvent();
  return (
    <header className="topbar">
      <Link to="/" className="brand"><span className="serif">Dear, Our Christmas</span></Link>
      <nav className="nav">
        <NavLink to="/" end>마을</NavLink>
        <NavLink to="/ornaments">오너먼트</NavLink>
        <NavLink to="/letters">편지</NavLink>
        <NavLink to="/album">앨범</NavLink>
        {revealed && <NavLink to="/mailbox">우편함</NavLink>}
        <NavLink to="/status">준비 현황</NavLink>
        {me?.role === 'admin' && <NavLink to="/admin">관리</NavLink>}
      </nav>
      <div className="who">
        <span>{me?.name}님</span>
        <button className="link" onClick={signOut}>나가기</button>
      </div>
    </header>
  );
}

export function Page({ title, sub, children, eyebrow, back = true }: { title: string; sub?: string; eyebrow?: string; children: React.ReactNode; back?: boolean }) {
  return (
    <main className="page">
      {back && <Link to="/" className="back">← 크리스마스 마을로</Link>}
      {eyebrow && <div className="eyebrow">{eyebrow}</div>}
      <h1 className="page-title">{title}</h1>
      {sub && <p className="page-sub">{sub}</p>}
      {children}
    </main>
  );
}

export function Countdown({ compact }: { compact?: boolean }) {
  const { left, loaded } = useEvent();
  const t = splitLeft(left);
  const cells = [[t.d, 'DAYS'], [t.h, 'HOURS'], [t.m, 'MIN'], [t.s, 'SEC']] as const;
  return (
    <div className={`countdown ${compact ? 'compact' : ''}`} aria-live="off" aria-label={`공개일까지 ${t.d}일 ${t.h}시간 ${t.m}분`}>
      {cells.map(([v, l]) => (
        <div key={l} className="cd-cell"><div className="cd-num serif">{loaded ? pad(v) : '--'}</div><div className="cd-lab">{l}</div></div>
      ))}
    </div>
  );
}

export function Choice<T extends string>({ value, options, onChange, label, render }: { value: T; options: readonly (readonly [T, string])[] | [T, string][]; onChange: (v: T) => void; label: string; render?: (v: T, l: string) => React.ReactNode }) {
  return (
    <div className="field">
      <div className="label">{label}</div>
      <div className="chips" role="radiogroup" aria-label={label}>
        {options.map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} className={`chip ${value === v ? 'on' : ''}`} onClick={() => onChange(v)}>
            {render ? render(v, l) : l}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-ui" aria-hidden="true" />
      <span><span className="toggle-label">{label}</span>{hint && <span className="hint">{hint}</span>}</span>
    </label>
  );
}

export function SaveState({ state }: { state: 'idle' | 'saving' | 'saved' | 'error' }) {
  const t = { idle: '', saving: '저장하는 중…', saved: '자동 저장됨', error: '저장하지 못했어요. 잠시 후 다시 시도해요.' }[state];
  return <span className={`savestate ${state}`} aria-live="polite">{t}</span>;
}

export function Loading({ text = '불러오는 중이에요…' }: { text?: string }) {
  return <div className="loading">{text}</div>;
}

export function Sealed({ text }: { text?: string }) {
  text = text || `누군가의 소중한 마음이 담겨 있어요. ${openDay()}에 만나요!`;
  return <div className="sealed-note"><span aria-hidden="true">🔒</span> {text}</div>;
}
