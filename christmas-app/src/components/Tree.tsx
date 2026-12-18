import React, { useRef, useState } from 'react';
import Ornament, { Decor, autoPos, clampToTree, SLOTS } from './Ornament';

export type TreeItem = Decor & { id: string; pos_x?: number | null; pos_y?: number | null; name?: string | null; locked?: boolean; fresh?: boolean; mine?: boolean; dim?: boolean };

const LIGHTS = Array.from({ length: 44 }, (_, i) => {
  const r1 = (Math.sin(i * 12.9898) * 43758.5453) % 1, r2 = (Math.sin(i * 78.233) * 12345.6789) % 1;
  const y = 0.2 + Math.abs(r1) * 0.62;
  const hw = ((y - 0.12) / 0.74) * 0.34;
  return { x: 0.5 + (Math.abs(r2) - 0.5) * 2 * hw, y, d: (i % 7) * 0.4, c: ['#ffd98a', '#ffefc2', '#ff9f7a', '#fff4dc'][i % 4] };
});

export default function Tree({
  items, onPick, starLit = false, placing, ornamentSize = 40, children,
}: {
  items: TreeItem[]; onPick?: (id: string) => void; starLit?: boolean;
  placing?: { onPlace: (x: number, y: number) => void }; ornamentSize?: number; children?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState(false);
  const place = (e: React.PointerEvent) => {
    if (!placing || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const p = clampToTree((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    placing.onPlace(+p.x.toFixed(4), +p.y.toFixed(4));
  };
  return (
    <div
      ref={ref}
      className={`tree ${placing ? 'tree-placing' : ''}`}
      onPointerDown={(e) => { if (placing) { setDrag(true); (e.target as Element).setPointerCapture?.(e.pointerId); place(e); } }}
      onPointerMove={(e) => { if (placing && drag) place(e); }}
      onPointerUp={() => setDrag(false)}
    >
      <svg viewBox="0 0 400 500" className="tree-svg" aria-hidden="true">
        <defs>
          <linearGradient id="tg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2f6b47" /><stop offset="1" stopColor="#123a26" />
          </linearGradient>
          <radialGradient id="starglow"><stop offset="0" stopColor="#fff3c4" stopOpacity=".95" /><stop offset="1" stopColor="#ffd77a" stopOpacity="0" /></radialGradient>
        </defs>
        <rect x="186" y="428" width="28" height="44" rx="3" fill="#4a2e1c" />
        {[0, 1, 2, 3].map((i) => {
          const top = 60 + i * 82; const bot = top + 150; const w = 70 + i * 42;
          return <path key={i} d={`M200 ${top} C ${200 - w * 0.4} ${top + 60}, ${200 - w * 0.8} ${bot - 30}, ${200 - w - 10} ${bot} Q 200 ${bot + 22} ${200 + w + 10} ${bot} C ${200 + w * 0.8} ${bot - 30}, ${200 + w * 0.4} ${top + 60}, 200 ${top} Z`} fill="url(#tg)" stroke="#0b2617" strokeWidth="2" />;
        })}
        {[0, 1, 2, 3].map((i) => (
          <path key={'gar' + i} d={`M${130 - i * 30} ${150 + i * 82} Q 200 ${190 + i * 84} ${270 + i * 30} ${140 + i * 82}`} stroke="#d8b878" strokeOpacity=".55" strokeWidth="2" fill="none" strokeDasharray="1 5" strokeLinecap="round" />
        ))}
        {LIGHTS.map((l, i) => <circle key={i} className="tree-light" style={{ animationDelay: `${l.d}s` }} cx={l.x * 400} cy={l.y * 500} r="3.2" fill={l.c} />)}
        <g transform="translate(200 52)" className={starLit ? 'star-lit' : 'star-dim'}>
          <circle r="46" fill="url(#starglow)" opacity={starLit ? 1 : 0.15} />
          <path d="M0,-28 L8,-9 L28,-8 L12,5 L18,26 L0,14 L-18,26 L-12,5 L-28,-8 L-8,-9 Z" fill={starLit ? '#ffe08a' : '#8a7a4c'} stroke="#f6e3a8" strokeWidth="1.5" />
        </g>
      </svg>
      {items.map((it, idx) => {
        const auto = items.slice(0, idx).filter((x) => x.pos_x == null || x.pos_y == null).length;
        const p = it.pos_x != null && it.pos_y != null ? { x: it.pos_x, y: it.pos_y } : (SLOTS[auto] || autoPos(it.id));
        const Tag: any = onPick && !placing ? 'button' : 'div';
        return (
          <Tag
            key={it.id}
            className={`tree-orn ${it.fresh ? 'fresh' : ''} ${it.mine ? 'mine' : ''} ${it.dim ? 'dim' : ''}`}
            style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, width: ornamentSize, height: ornamentSize }}
            onClick={onPick && !placing ? () => onPick(it.id) : undefined}
            aria-label={onPick ? `${it.name ? it.name + '님의 ' : ''}오너먼트 열기` : undefined}
          >
            <Ornament d={it} size={ornamentSize} locked={it.locked} />
            {it.name ? <span className="orn-name">{it.name}</span> : null}
          </Tag>
        );
      })}
      {children}
    </div>
  );
}
