'use client';

import { AnimatePresence, motion, useAnimation } from 'framer-motion';
import { type ReactNode, useEffect, useState } from 'react';
import { cx } from '@/components/learn/lesson/glass';
import { emitOcean } from '@/lib/learn/ocean-events';
import { Results, type Summary, useCoarsePointer, usePrefersReducedMotion } from './stage';

/**
 * Frame for the DOM-based (Wordwall-style) games: themed stage, intro card,
 * results card. The game itself is rendered only after "Play".
 */
export function DomShell({
  title,
  tagline,
  art,
  help,
  accent,
  bg,
  summary,
  onDone,
  children,
}: {
  title: string;
  tagline: string;
  art: ReactNode;
  help: { keys: string; touch: string; what: string }[];
  accent: string;
  bg: string;
  summary: Summary | null;
  onDone: (s: Summary) => void;
  children: ReactNode;
}) {
  const [started, setStarted] = useState(false);
  const coarse = useCoarsePointer();

  useEffect(() => {
    if (started) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        if (e.target instanceof HTMLButtonElement) return;
        e.preventDefault();
        setStarted(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [started]);

  useEffect(() => {
    if (summary) emitOcean('complete');
  }, [summary]);

  return (
    <div
      className={cx(
        'relative min-h-[30rem] overflow-hidden rounded-2xl text-white shadow-[0_10px_40px_rgba(0,10,30,0.5)] ring-1 ring-white/15',
        bg,
      )}
    >
      {started && children}
      <AnimatePresence>
        {!started && (
          <motion.div
            key="intro"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 1.04 }}
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-5 text-center"
          >
            <div className="h-24 w-36">{art}</div>
            <h3 className="text-3xl font-extrabold tracking-tight drop-shadow">{title}</h3>
            <p className="max-w-md text-sm text-white/85">{tagline}</p>
            <ul className="grid w-full max-w-md gap-1.5 text-left text-xs sm:text-sm">
              {help.map((h) => (
                <li key={h.what} className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-1.5">
                  <kbd className="shrink-0 rounded-md bg-white/90 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-900">
                    {coarse ? h.touch : h.keys}
                  </kbd>
                  <span>{h.what}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setStarted(true)}
              className={cx(
                'mt-1 min-h-12 rounded-full bg-gradient-to-r px-8 text-lg font-extrabold text-slate-950 shadow-lg transition hover:brightness-110 active:scale-95',
                accent,
              )}
            >
              ▶ Play
            </button>
          </motion.div>
        )}
        {summary && (
          <motion.div
            key="over"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
          >
            <Results summary={summary} onContinue={() => onDone(summary)} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Confetti/particle burst made of DOM nodes. Re-key it to fire again. */
export function Burst({
  colors = ['#ffe27a', '#4de3a5', '#5ad7ff', '#ff6b8b', '#b78cff'],
  count = 18,
  spread = 140,
}: {
  colors?: string[];
  count?: number;
  spread?: number;
}) {
  const reduced = usePrefersReducedMotion();
  const [parts] = useState(() =>
    Array.from({ length: count }, (_, i) => ({
      id: `p${i}`,
      a: (i / count) * Math.PI * 2 + Math.random() * 0.4,
      d: spread * (0.5 + Math.random() * 0.5),
      c: colors[i % colors.length],
      s: 5 + Math.random() * 7,
      r: Math.random() * 360,
    })),
  );
  if (reduced) return null;
  return (
    <span className="pointer-events-none absolute left-1/2 top-1/2 z-30" aria-hidden>
      {parts.map((p) => (
        <motion.span
          key={p.id}
          className="absolute rounded-sm"
          style={{ width: p.s, height: p.s * 0.6, background: p.c }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
          animate={{
            x: Math.cos(p.a) * p.d,
            y: Math.sin(p.a) * p.d + 40,
            opacity: 0,
            rotate: p.r + 360,
          }}
          transition={{ duration: 0.9, ease: 'easeOut' }}
        />
      ))}
    </span>
  );
}

/** Screen-shake wrapper: change `trigger` to shake. */
export function Shake({ trigger, children, className }: { trigger: number; children: ReactNode; className?: string }) {
  const reduced = usePrefersReducedMotion();
  const controls = useAnimation();
  useEffect(() => {
    if (!trigger || reduced) return;
    void controls.start({ x: [0, -10, 9, -6, 4, 0], transition: { duration: 0.4 } });
  }, [trigger, reduced, controls]);
  return (
    <motion.div className={className} animate={controls}>
      {children}
    </motion.div>
  );
}

export function useKeys(handler: (e: KeyboardEvent) => void, active = true) {
  useEffect(() => {
    if (!active) return;
    const on = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      // Let a focused button handle its own Enter/Space click.
      if (e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space')) return;
      handler(e);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });
}

export function ScorePill({ score }: { score: number }) {
  return (
    <AnimatePresence mode="popLayout">
      <motion.span
        key={score}
        initial={{ scale: 1.5, color: '#ffffff' }}
        animate={{ scale: 1, color: '#ffe27a' }}
        className="inline-block rounded-full bg-slate-950/50 px-3 py-1 text-sm font-black tabular-nums ring-1 ring-white/20"
      >
        {score.toLocaleString()} pts
      </motion.span>
    </AnimatePresence>
  );
}
