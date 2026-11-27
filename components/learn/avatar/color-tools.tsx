'use client';

import { motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  hexToHsv,
  hexToRgb,
  hslToHex,
  type Hsv,
  hsvToHex,
  normalizeHex,
  readableInk,
  rgbToHex,
} from '@/lib/learn/color';

export type ColorChange = (hex: string, opts: { commit: boolean }) => void;

/* ------------------------------------------------------------ honeycomb */

const RING_LIGHTNESS = [1, 0.9, 0.8, 0.68, 0.56, 0.44, 0.32];
const R = 10; // hex circumradius in SVG units
const HW = Math.sqrt(3) * R; // pointy-top hex width
const RADIUS = 6; // rings → 127 cells

export interface HexCell {
  key: string;
  cx: number;
  cy: number;
  color: string;
}

/**
 * The classic honeycomb palette: concentric rings of pointy-top hexagons,
 * white in the middle, hue by angle (blue on top, magenta right, red/orange
 * bottom, green left) and darker toward the rim.
 */
export function honeycombCells(): HexCell[] {
  const cells: HexCell[] = [];
  for (let row = -RADIUS; row <= RADIUS; row++) {
    const len = 2 * RADIUS + 1 - Math.abs(row);
    for (let i = 0; i < len; i++) {
      const cx = (i - (len - 1) / 2) * HW;
      const cy = row * 1.5 * R;
      // axial coordinates → ring distance
      const q = i - (row < 0 ? RADIUS + row : RADIUS);
      const ring = Math.max(Math.abs(q), Math.abs(row), Math.abs(q + row));
      let color = '#ffffff';
      if (ring > 0) {
        const angle = (Math.atan2(cy, cx) * 180) / Math.PI; // clockwise, y down
        const hue = (angle + 300 + 360) % 360;
        color = hslToHex(hue, ring === 1 ? 0.85 : 0.95, RING_LIGHTNESS[ring]);
      }
      cells.push({ key: `${row}:${i}`, cx, cy, color });
    }
  }
  return cells;
}

const GRAYS = Array.from({ length: 13 }, (_, i) => {
  const v = Math.round(240 - (i * 220) / 12);
  return rgbToHex({ r: v, g: v, b: v });
});

function hexPath(cx: number, cy: number, r: number) {
  const pts = Array.from({ length: 6 }, (_, k) => {
    const a = (Math.PI / 180) * (60 * k - 90);
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
  });
  return `M${pts.join('L')}Z`;
}

export function HoneycombPicker({
  value,
  onChange,
}: { value: string; onChange: ColorChange }) {
  const cells = useMemo(honeycombCells, []);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const last = useRef<string | null>(null);
  const current = normalizeHex(value);

  const top = -RADIUS * 1.5 * R - R;
  const grayY = RADIUS * 1.5 * R + R * 2.6;
  const bwY = grayY + R * 2.9;
  const width = (2 * RADIUS + 1) * HW + 4;
  const height = bwY + R * 2.2 - top;
  const grayCells: HexCell[] = GRAYS.map((g, i) => ({
    key: `g${i}`,
    cx: (i - 6) * HW * 0.98,
    cy: grayY + (i % 2 ? R * 0.9 : 0),
    color: g,
  }));
  const bw: (HexCell & { r: number })[] = [
    {
      key: 'white',
      cx: -HW * 1.25,
      cy: bwY + R * 0.4,
      color: '#ffffff',
      r: R * 1.6,
    },
    {
      key: 'black',
      cx: HW * 1.25,
      cy: bwY + R * 0.4,
      color: '#000000',
      r: R * 1.6,
    },
  ];
  const all = [...cells, ...grayCells, ...bw.map(({ r: _r, ...c }) => c)];

  function pick(clientX: number, clientY: number, commit: boolean) {
    const svg = svgRef.current;
    if (!svg) return;
    const box = svg.getBoundingClientRect();
    const x = ((clientX - box.left) / box.width) * width - width / 2;
    const y = ((clientY - box.top) / box.height) * height + top;
    let best: HexCell | null = null;
    let bestD = Number.POSITIVE_INFINITY;
    for (const c of all) {
      const d = (c.cx - x) ** 2 + (c.cy - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    if (!best || bestD > (R * 1.8) ** 2) return;
    if (best.color !== last.current || commit) {
      last.current = best.color;
      onChange(best.color, { commit });
    }
  }

  const selected = all.find((c) => c.color === current);

  return (
    <svg
      ref={svgRef}
      viewBox={`${-width / 2} ${top} ${width} ${height}`}
      className="mx-auto block w-full max-w-[330px] touch-none select-none"
      aria-label="Honeycomb color palette"
      onPointerDown={(e) => {
        dragging.current = true;
        (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
        pick(e.clientX, e.clientY, false);
      }}
      onPointerMove={(e) =>
        dragging.current && pick(e.clientX, e.clientY, false)
      }
      onPointerUp={(e) => {
        dragging.current = false;
        pick(e.clientX, e.clientY, true);
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
    >
      {cells.map((c) => (
        <path
          key={c.key}
          d={hexPath(c.cx, c.cy, R)}
          fill={c.color}
          stroke="rgba(0,0,0,0.18)"
          strokeWidth={0.6}
          aria-label={c.color}
          className="cursor-pointer"
        />
      ))}
      {grayCells.map((c) => (
        <path
          key={c.key}
          d={hexPath(c.cx, c.cy, R)}
          fill={c.color}
          stroke="rgba(0,0,0,0.18)"
          strokeWidth={0.6}
          className="cursor-pointer"
        />
      ))}
      {bw.map((c) => (
        <path
          key={c.key}
          d={hexPath(c.cx, c.cy, c.r)}
          fill={c.color}
          stroke="rgba(0,0,0,0.3)"
          strokeWidth={0.8}
          className="cursor-pointer"
        />
      ))}
      {selected && (
        <g pointerEvents="none">
          <path
            d={hexPath(
              selected.cx,
              selected.cy,
              selected.key === 'white' || selected.key === 'black'
                ? R * 1.6
                : R,
            )}
            fill="none"
            stroke="#ffffff"
            strokeWidth={2.6}
            strokeLinejoin="round"
          />
          <path
            d={hexPath(
              selected.cx,
              selected.cy,
              (selected.key === 'white' || selected.key === 'black'
                ? R * 1.6
                : R) + 1.7,
            )}
            fill="none"
            stroke="#0b1b2b"
            strokeWidth={1.2}
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  );
}

/* ------------------------------------------------------------ free picker */

function useDrag(onMove: (fx: number, fy: number, commit: boolean) => void) {
  const ref = useRef<HTMLDivElement>(null);
  const active = useRef(false);
  const handle = (e: React.PointerEvent, commit: boolean) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const fx = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    const fy = Math.min(1, Math.max(0, (e.clientY - box.top) / box.height));
    onMove(fx, fy, commit);
  };
  return {
    ref,
    onPointerDown: (e: React.PointerEvent) => {
      active.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      handle(e, false);
    },
    onPointerMove: (e: React.PointerEvent) =>
      active.current && handle(e, false),
    onPointerUp: (e: React.PointerEvent) => {
      if (!active.current) return;
      active.current = false;
      handle(e, true);
    },
    onPointerCancel: () => {
      active.current = false;
    },
  };
}

/** Saturation/value square + hue slider + hex/RGB fields: 16.7M colors. */
export function FreePicker({
  value,
  onChange,
}: { value: string; onChange: ColorChange }) {
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value));
  const [hexText, setHexText] = useState(value);
  const lastEmitted = useRef(value);

  // follow external changes (honeycomb, recents) without losing hue on greys
  useEffect(() => {
    if (normalizeHex(value) === normalizeHex(lastEmitted.current)) return;
    const next = hexToHsv(value);
    setHsv((h) => (next.s === 0 || next.v === 0 ? { ...next, h: h.h } : next));
    setHexText(value);
    lastEmitted.current = value;
  }, [value]);

  function emit(next: Hsv, commit: boolean) {
    setHsv(next);
    const hex = hsvToHex(next);
    lastEmitted.current = hex;
    setHexText(hex);
    onChange(hex, { commit });
  }

  const sv = useDrag((fx, fy, commit) =>
    emit({ h: hsv.h, s: fx, v: 1 - fy }, commit),
  );
  const hue = useDrag((fx, _fy, commit) =>
    emit({ ...hsv, h: Math.min(359.9, fx * 360) }, commit),
  );
  const hex = hsvToHex(hsv);
  const rgb = hexToRgb(hex);
  const pureHue = hsvToHex({ h: hsv.h, s: 1, v: 1 });

  function setRgb(part: 'r' | 'g' | 'b', raw: string) {
    const n = Math.max(0, Math.min(255, Number.parseInt(raw || '0', 10) || 0));
    const nextHex = rgbToHex({ ...rgb, [part]: n });
    emit(hexToHsv(nextHex), true);
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        {...sv}
        className="relative h-44 w-full cursor-crosshair touch-none overflow-hidden rounded-2xl shadow-inner ring-1 ring-black/20"
        style={{ background: pureHue }}
        role="slider"
        aria-label="Saturation and brightness"
        aria-valuenow={Math.round(hsv.s * 100)}
        tabIndex={0}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 0.1 : 0.02;
          const map: Record<string, Hsv> = {
            ArrowLeft: { ...hsv, s: Math.max(0, hsv.s - step) },
            ArrowRight: { ...hsv, s: Math.min(1, hsv.s + step) },
            ArrowUp: { ...hsv, v: Math.min(1, hsv.v + step) },
            ArrowDown: { ...hsv, v: Math.max(0, hsv.v - step) },
          };
          if (map[e.key]) {
            e.preventDefault();
            emit(map[e.key], true);
          }
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-r from-white to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-black to-transparent" />
        <div
          className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.5),0_3px_8px_rgba(0,0,0,0.4)]"
          style={{
            left: `${hsv.s * 100}%`,
            top: `${(1 - hsv.v) * 100}%`,
            background: hex,
          }}
        />
      </div>

      <div
        {...hue}
        className="relative h-5 w-full cursor-pointer touch-none rounded-full ring-1 ring-black/20"
        style={{
          background:
            'linear-gradient(90deg,#f00 0%,#ff0 16.6%,#0f0 33.3%,#0ff 50%,#00f 66.6%,#f0f 83.3%,#f00 100%)',
        }}
        role="slider"
        aria-label="Hue"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        tabIndex={0}
        onKeyDown={(e) => {
          const d = e.key === 'ArrowLeft' ? -4 : e.key === 'ArrowRight' ? 4 : 0;
          if (d) {
            e.preventDefault();
            emit({ ...hsv, h: (hsv.h + d + 360) % 360 }, true);
          }
        }}
      >
        <div
          className="pointer-events-none absolute top-1/2 size-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.45),0_3px_8px_rgba(0,0,0,0.35)]"
          style={{ left: `${(hsv.h / 360) * 100}%`, background: pureHue }}
        />
      </div>

      <div className="flex items-end gap-2">
        <div
          className="size-11 shrink-0 rounded-xl shadow ring-2 ring-white/70"
          style={{ background: hex }}
          aria-hidden
        />
        <label className="flex min-w-0 flex-[1.4] flex-col text-[10px] font-bold uppercase tracking-wider text-white/60">
          Hex
          <input
            value={hexText}
            onChange={(e) => {
              setHexText(e.target.value);
              const n = normalizeHex(e.target.value);
              if (
                n &&
                n.length === 7 &&
                e.target.value.replace('#', '').length === 6
              )
                emit(hexToHsv(n), true);
            }}
            onBlur={() => {
              const n = normalizeHex(hexText);
              if (n) emit(hexToHsv(n), true);
              else setHexText(hex);
            }}
            spellCheck={false}
            maxLength={7}
            className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-2 py-2 font-mono text-sm text-white outline-none focus:border-cyan-300"
          />
        </label>
        {(['r', 'g', 'b'] as const).map((part) => (
          <label
            key={part}
            className="flex w-12 flex-col text-[10px] font-bold uppercase tracking-wider text-white/60"
          >
            {part}
            <input
              type="number"
              min={0}
              max={255}
              inputMode="numeric"
              value={rgb[part]}
              onChange={(e) => setRgb(part, e.target.value)}
              className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-1 py-2 text-center font-mono text-sm text-white outline-none [appearance:textfield] focus:border-cyan-300 [&::-webkit-inner-spin-button]:appearance-none"
            />
          </label>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ studio */

export function SwatchRow({
  colors,
  value,
  onPick,
  label,
}: {
  colors: string[];
  value?: string;
  onPick: (hex: string) => void;
  label?: string;
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-2"
      role="listbox"
      aria-label={label}
    >
      {colors.map((c) => {
        const on = normalizeHex(c) === normalizeHex(value ?? '');
        return (
          <motion.button
            key={c}
            type="button"
            whileTap={{ scale: 0.85 }}
            onClick={() => onPick(c)}
            className={`relative size-8 rounded-full shadow ring-2 transition ${on ? 'scale-110 ring-white' : 'ring-white/20 hover:ring-white/60'}`}
            style={{ background: c }}
            role="option"
            aria-selected={on}
            aria-label={c}
            title={c}
          >
            {on && (
              <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-sky-500 text-[9px] font-black text-white ring-2 ring-white">
                ✓
              </span>
            )}
          </motion.button>
        );
      })}
    </div>
  );
}

/** Honeycomb ⇄ free picker with recent colors. */
export function ColorStudio({
  value,
  onChange,
  recent,
  presets,
  compact = false,
}: {
  value: string;
  onChange: ColorChange;
  recent: string[];
  presets?: string[];
  compact?: boolean;
}) {
  const [mode, setMode] = useState<'honeycomb' | 'free'>('honeycomb');
  const ink = readableInk(value);
  return (
    <div className="flex flex-col gap-3">
      {presets && (
        <SwatchRow
          colors={presets}
          value={value}
          onPick={(c) => onChange(c, { commit: true })}
          label="Suggested colors"
        />
      )}
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex rounded-full bg-black/30 p-1 text-xs font-bold"
          role="tablist"
        >
          {(['honeycomb', 'free'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={`rounded-full px-3 py-1.5 transition ${mode === m ? 'bg-white text-slate-900 shadow' : 'text-white/70 hover:text-white'}`}
            >
              {m === 'honeycomb' ? '⬢ Palette' : '🎨 Any color'}
            </button>
          ))}
        </div>
        <span
          className="rounded-full px-3 py-1 font-mono text-xs font-bold shadow ring-1 ring-white/30"
          style={{ background: value, color: ink }}
        >
          {value.toUpperCase()}
        </span>
      </div>
      <div className={compact ? '' : 'min-h-[260px]'}>
        {mode === 'honeycomb' ? (
          <HoneycombPicker value={value} onChange={onChange} />
        ) : (
          <FreePicker value={value} onChange={onChange} />
        )}
      </div>
      {recent.length > 0 && (
        <div>
          <div className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-white/55">
            Recent
          </div>
          <SwatchRow
            colors={recent}
            value={value}
            onPick={(c) => onChange(c, { commit: true })}
            label="Recent colors"
          />
        </div>
      )}
    </div>
  );
}
