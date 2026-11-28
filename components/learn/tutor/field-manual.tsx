'use client';

import { motion } from 'framer-motion';
import { useState } from 'react';
import type { FieldManualItem } from '@/lib/learn/tutor/types';

/** Built-in illustration: Valko's little field notebook with a bug and a check. */
export function ManualSvg({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 120" className={className} role="img" aria-label="Field manual illustration" shapeRendering="crispEdges">
      <rect width="220" height="120" rx="16" fill="#bfe9ff" />
      <rect y="86" width="220" height="34" fill="#8fd3f5" />
      {[18, 52, 160, 196].map((x, i) => (
        <circle key={x} cx={x} cy={22 + (i % 2) * 14} r={4 + (i % 3)} fill="#ffffff" opacity="0.7" />
      ))}
      {/* notebook */}
      <rect x="58" y="22" width="104" height="76" rx="6" fill="#fffaf0" stroke="#3a2a40" strokeWidth="3" />
      <rect x="108" y="22" width="4" height="76" fill="#f3a6c4" />
      {[36, 48, 60, 72, 84].map((y) => (
        <rect key={y} x="68" y={y} width="34" height="3" fill="#d8e6f5" />
      ))}
      {/* bug (mistake) */}
      <g transform="translate(78 54)">
        <rect x="-8" y="-6" width="16" height="12" fill="#ff7a8a" stroke="#3a2a40" strokeWidth="2" />
        <rect x="-4" y="-11" width="8" height="5" fill="#3a2a40" />
        <rect x="-13" y="-3" width="5" height="2" fill="#3a2a40" />
        <rect x="8" y="-3" width="5" height="2" fill="#3a2a40" />
        <rect x="-13" y="3" width="5" height="2" fill="#3a2a40" />
        <rect x="8" y="3" width="5" height="2" fill="#3a2a40" />
      </g>
      <path d="M66 70 L92 44" stroke="#ff4d6d" strokeWidth="4" />
      {/* check (fix) */}
      <path d="M122 58 L132 68 L152 44" fill="none" stroke="#2bbf8a" strokeWidth="6" strokeLinecap="square" />
      {[120, 132, 144].map((x) => (
        <rect key={x} x={x} y="80" width="10" height="3" fill="#d8e6f5" />
      ))}
      {/* tiny heart */}
      <path d="M176 70 l6 -6 a4 4 0 0 1 6 6 l-12 12 l-12 -12 a4 4 0 0 1 6 -6 z" fill="#ff8fc0" stroke="#3a2a40" strokeWidth="2" />
    </svg>
  );
}

export function FieldManual({ items, illustration, title }: { items: FieldManualItem[]; illustration?: string | null; title: string }) {
  const [imgOk, setImgOk] = useState(!!illustration);
  return (
    <motion.section
      initial={{ opacity: 0, y: 16, rotate: -1 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      className="tv-notebook relative z-[1] overflow-hidden p-4 pl-12"
      aria-labelledby="tv-manual-title"
    >
      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-pink-500">Valko’s field manual</p>
      <h3 id="tv-manual-title" className="text-lg font-extrabold leading-tight text-[#3a2a40]">
        {title}: mistakes → fixes
      </h3>
      <div className="my-3 overflow-hidden rounded-2xl border-2 border-[#3a2a40]/80">
        {illustration && imgOk ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={illustration} alt={`Illustration for ${title}`} className="block max-h-56 w-full object-cover" onError={() => setImgOk(false)} />
        ) : (
          <ManualSvg className="block h-auto w-full" />
        )}
      </div>
      <ol className="flex flex-col gap-3">
        {items.map((it, i) => (
          <li key={it.mistake} className="rounded-2xl bg-white/70 p-3 shadow-sm">
            <p className="flex gap-2 text-sm font-bold text-rose-700">
              <span aria-hidden>🐛</span>
              <span>
                <span className="mr-1 text-[10px] font-black uppercase tracking-wider text-rose-400">Bug {i + 1}</span>
                {it.mistake}
              </span>
            </p>
            <p className="mt-1 flex gap-2 text-sm font-semibold text-emerald-800">
              <span aria-hidden>✅</span>
              <span>{it.fix}</span>
            </p>
            <p className="mt-1 pl-6 text-xs text-slate-600">Why: {it.why}</p>
          </li>
        ))}
      </ol>
    </motion.section>
  );
}
