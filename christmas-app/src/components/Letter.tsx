import React, { forwardRef, useState } from 'react';
import { PAPERS, ENVELOPES, STAMPS, WAXES, letterTypeLabel, GIFTS, openDay } from '../lib';
import { PhotoGallery } from './Photos';

export type LetterLook = { paper: string; theme: string; envelope: string; stamp: string; wax: string; stickers: string[] };

const THEME_DECOR: Record<string, string> = { classic: '', pine: 'theme-pine', starry: 'theme-starry', candy: 'theme-candy', vintage: 'theme-vintage' };

export const LetterSheet = forwardRef<HTMLDivElement, {
  look: LetterLook; to?: string; from?: string | null; type: string; content: string; gift?: string | null;
  photos?: { type: string; id: string | null; sample?: string[] }; date?: string;
}>(function LetterSheet({ look, to, from, type, content, gift, photos, date }, ref) {
  const p = PAPERS[look.paper] || PAPERS.ivory;
  return (
    <div ref={ref} className={`sheet ${THEME_DECOR[look.theme] || ''}`} style={{ backgroundColor: p.bg, color: p.ink, ['--line' as any]: p.line }}>
      <div className="sheet-head">
        <span className="sheet-type">{letterTypeLabel(type)}</span>
        {date && <span className="sheet-date">{date}</span>}
      </div>
      {to && <div className="sheet-to hand">Dear. {to}</div>}
      <div className="sheet-body hand">{content || '…'}</div>
      {gift && GIFTS[gift] && (
        <div className="gift-tag"><span aria-hidden="true">{GIFTS[gift][0]}</span> 당신에게 <b>{GIFTS[gift][1]}</b>을(를) 선물할게요</div>
      )}
      {photos && <PhotoGallery parentType={photos.type} parentId={photos.id} sample={photos.sample} />}
      <div className="sheet-from hand">From. {from || '12기의 어느 동료로부터'}</div>
      {look.stickers?.length ? (
        <div className="stickers" aria-hidden="true">{look.stickers.map((s, i) => <span key={i} style={{ left: `${8 + ((i * 29) % 80)}%`, top: `${i % 2 ? 6 : 82}%`, transform: `rotate(${((i * 37) % 40) - 20}deg)` }}>{s}</span>)}</div>
      ) : null}
    </div>
  );
});

export function Envelope({ look, to, sealed = true, small, label }: { look: LetterLook; to?: string; sealed?: boolean; small?: boolean; label?: string }) {
  const e = ENVELOPES[look.envelope] || ENVELOPES.burgundy;
  return (
    <div className={`envelope ${small ? 'small' : ''}`} style={{ background: e.bg, color: e.ink }} aria-label={label}>
      <div className="env-flap" style={{ borderTopColor: shade(e.bg) }} />
      <div className="env-stamp" aria-hidden="true">{STAMPS[look.stamp]?.[0] || '🎄'}</div>
      {to && <div className="env-to hand">To. {to}</div>}
      {sealed && <div className="wax" style={{ background: WAXES[look.wax]?.[0] || '#8e1b24' }} aria-hidden="true">✦</div>}
    </div>
  );
}

function shade(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.round(v * 0.82));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// 봉투 → 편지 접기 → 왁스 봉인 애니메이션
export function SealAnimation({ look, onDone, message }: { look: LetterLook; onDone: () => void; message?: React.ReactNode }) {
  const [stage, setStage] = useState(0);
  React.useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t1 = setTimeout(() => setStage(1), reduce ? 0 : 700);
    const t2 = setTimeout(() => setStage(2), reduce ? 0 : 1500);
    const t3 = setTimeout(() => setStage(3), reduce ? 50 : 2300);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, []);
  return (
    <div className="seal-layer" role="dialog" aria-label="편지 봉인 완료">
      <div className={`seal-stage s${stage}`}>
        <div className="seal-paper" style={{ background: PAPERS[look.paper]?.bg }} />
        <Envelope look={look} sealed={stage >= 2} />
      </div>
      {stage >= 3 && (
        <div className="seal-msg">
          <p>{message || <>당신의 마음이 안전하게 봉인되었어요.<br />{openDay()} 아침, 소중한 동료에게 전달됩니다.</>}</p>
          <button className="btn primary" onClick={onDone}>확인</button>
        </div>
      )}
    </div>
  );
}
