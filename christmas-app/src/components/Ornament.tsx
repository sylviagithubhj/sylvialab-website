import React, { useId } from 'react';
import { COLORS } from '../lib';

export type Decor = { shape: string; color: string; finish: string; pattern: string; emoji?: string };

function starPath(cx: number, cy: number, n: number, ro: number, ri: number, rot = -Math.PI / 2) {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? ri : ro;
    const a = rot + (i * Math.PI) / n;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}

const SHAPE_PATHS: Record<string, string> = {
  round: 'M50,24 a34,34 0 1,0 0.01,0 Z',
  star: starPath(50, 60, 5, 38, 17),
  heart: 'M50,92 C18,70 12,52 18,38 C24,24 42,22 50,36 C58,22 76,24 82,38 C88,52 82,70 50,92 Z',
  snowflake: starPath(50, 58, 6, 36, 22, 0),
  ribbon: 'M50,52 C40,34 18,30 16,44 C14,58 36,62 46,56 L34,92 L46,86 L50,96 L54,86 L66,92 L54,56 C64,62 86,58 84,44 C82,30 60,34 50,52 Z',
  bell: 'M50,24 C34,24 28,38 28,52 C28,66 24,74 16,80 L84,80 C76,74 72,66 72,52 C72,38 66,24 50,24 Z M42,82 a8,8 0 0,0 16,0 Z',
  gingerbread: 'M50,22 a12,12 0 1,1 -0.01,0 Z M38,46 L62,46 L80,54 L78,62 L64,58 L64,72 L74,92 L62,94 L50,78 L38,94 L26,92 L36,72 L36,58 L22,62 L20,54 Z',
  gift: 'M20,40 L80,40 L80,92 L20,92 Z',
};

export default function Ornament({ d, size = 44, locked = false, name, glow = false, title }: { d: Decor; size?: number; locked?: boolean; name?: string | null; glow?: boolean; title?: string }) {
  const uid = useId().replace(/:/g, '');
  const c = COLORS[d.color] || COLORS.red;
  const path = SHAPE_PATHS[d.shape] || SHAPE_PATHS.round;
  const glass = d.finish === 'glass';
  const velvet = d.finish === 'velvet';
  const capY = d.shape === 'gingerbread' ? 8 : d.shape === 'gift' ? 26 : d.shape === 'heart' ? 24 : 12;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={title || '오너먼트'} style={{ overflow: 'visible', filter: glow ? 'drop-shadow(0 0 6px rgba(255,220,150,.9))' : undefined }}>
      <defs>
        <radialGradient id={`g${uid}`} cx="35%" cy="35%" r="75%">
          <stop offset="0%" stopColor={velvet ? c.base : c.light} stopOpacity={glass ? 0.85 : 1} />
          <stop offset="55%" stopColor={c.base} stopOpacity={glass ? 0.7 : 1} />
          <stop offset="100%" stopColor={c.dark} stopOpacity={glass ? 0.85 : 1} />
        </radialGradient>
        <clipPath id={`c${uid}`}><path d={path} /></clipPath>
        <pattern id={`p${uid}`} width="14" height="14" patternUnits="userSpaceOnUse">
          {d.pattern === 'dot' && <circle cx="7" cy="7" r="2.4" fill="rgba(255,255,255,.55)" />}
          {d.pattern === 'stripe' && <rect x="0" y="0" width="5" height="14" fill="rgba(255,255,255,.35)" transform="rotate(30 7 7)" />}
          {d.pattern === 'check' && <><rect width="7" height="7" fill="rgba(255,255,255,.25)" /><rect x="7" y="7" width="7" height="7" fill="rgba(255,255,255,.25)" /></>}
          {d.pattern === 'snow' && <path d="M7 2v10M2.7 4.5l8.6 5M2.7 9.5l8.6-5" stroke="rgba(255,255,255,.6)" strokeWidth="1.1" />}
        </pattern>
        <pattern id={`s${uid}`} width="9" height="9" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="3" r="0.9" fill="#fff" opacity=".9" /><circle cx="6.5" cy="7" r="0.7" fill="#fff8d0" opacity=".8" />
        </pattern>
      </defs>
      <line x1="50" y1="0" x2="50" y2={capY} stroke="#d9c38b" strokeWidth="1.2" />
      <rect x="43" y={capY - 2} width="14" height="9" rx="2" fill="#cdb26a" stroke="#8d7536" strokeWidth=".8" />
      <path d={path} fill={`url(#g${uid})`} stroke={c.dark} strokeWidth="1" />
      {d.shape === 'gift' && <path d="M50 40V92M20 62H80M50 40c-8-14-22-10-18-2 3 5 14 3 18 2 4 1 15 3 18-2 4-8-10-12-18 2Z" stroke={COLORS.gold.light} strokeWidth="5" fill="none" />}
      {d.pattern !== 'simple' && <rect x="0" y="0" width="100" height="100" fill={`url(#p${uid})`} clipPath={`url(#c${uid})`} />}
      {d.finish === 'glitter' && <rect x="0" y="0" width="100" height="100" fill={`url(#s${uid})`} clipPath={`url(#c${uid})`} />}
      {glass && <ellipse cx="38" cy="44" rx="8" ry="13" fill="#fff" opacity=".45" transform="rotate(30 38 44)" clipPath={`url(#c${uid})`} />}
      {!glass && !velvet && <ellipse cx="38" cy="44" rx="6" ry="9" fill="#fff" opacity=".18" transform="rotate(30 38 44)" clipPath={`url(#c${uid})`} />}
      {d.emoji ? <text x="50" y="66" textAnchor="middle" fontSize="26">{d.emoji}</text> : null}
      {locked && (
        <g transform="translate(66 70)">
          <circle r="11" fill="#1b2c22" stroke="#d8b878" strokeWidth="1.5" />
          <path d="M-4 -1v-3a4 4 0 0 1 8 0v3" stroke="#d8b878" strokeWidth="1.8" fill="none" />
          <rect x="-5.5" y="-1" width="11" height="8" rx="1.5" fill="#d8b878" />
        </g>
      )}
      {name ? <text x="50" y="112" textAnchor="middle" fontSize="13" fill="#f3e6c8">{name}</text> : null}
    </svg>
  );
}

// 트리 안쪽 위치로 맞추기 (정규화 좌표 0~1)
export const TREE = { apexY: 0.12, baseY: 0.86, halfW: 0.4 };
export function clampToTree(x: number, y: number) {
  const yy = Math.min(TREE.baseY - 0.03, Math.max(TREE.apexY + 0.08, y));
  const hw = ((yy - TREE.apexY) / (TREE.baseY - TREE.apexY)) * TREE.halfW * 0.92;
  const xx = Math.min(0.5 + hw, Math.max(0.5 - hw, x));
  return { x: xx, y: yy };
}
export function autoPos(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  const r1 = ((h >>> 0) % 10000) / 10000;
  const r2 = (((h >>> 0) / 10000) % 10000) / 10000;
  const y = TREE.apexY + 0.1 + Math.sqrt(r1) * (TREE.baseY - TREE.apexY - 0.14);
  return clampToTree(0.5 + (r2 - 0.5) * 2 * TREE.halfW, y);
}

// 겹치지 않게 미리 정해 둔 자리 (먼저 단 오너먼트부터 트리 전체에 고르게 퍼져요)
function buildSlots() {
  const out: { x: number; y: number; h: number }[] = [];
  const layer = (step: number, off: number) => {
    for (let y = TREE.apexY + 0.13 + off; y < TREE.baseY - 0.04; y += step * 0.86) {
      const hw = ((y - TREE.apexY) / (TREE.baseY - TREE.apexY)) * TREE.halfW * 0.86;
      const n = Math.max(1, Math.floor((hw * 2) / step));
      for (let i = 0; i < n; i++) {
        const x = 0.5 - hw + ((i + 0.5 + (off ? 0.5 : 0)) * (hw * 2)) / n;
        if (Math.abs(x - 0.5) <= hw) out.push({ x, y, h: Math.abs(Math.sin(x * 91.7 + y * 47.3) * 1000) % 1 });
      }
    }
  };
  const a: typeof out = []; const b: typeof out = [];
  layer(0.075, 0); a.push(...out.splice(0)); layer(0.075, 0.0375); b.push(...out.splice(0));
  return [...a.sort((p, q) => p.h - q.h), ...b.sort((p, q) => p.h - q.h)].map(({ x, y }) => clampToTree(x, y));
}
export const SLOTS = buildSlots();
