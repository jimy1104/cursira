'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { cx } from '@/components/learn/lesson/glass';

// Pomodoro: 25 min focus / 5 min break; after 4 focus rounds, a 25 min break.
const FOCUS = 25 * 60_000;
const SHORT = 5 * 60_000;
const LONG = 25 * 60_000;
const KEY = 'cursito:pomodoro';

type Phase = 'focus' | 'break' | 'long';
interface Timer {
  phase: Phase;
  /** Completed focus rounds in this set (0–4). */
  round: number;
  endsAt: number | null;
  /** Remaining ms while paused. */
  left: number;
}

const IDLE: Timer = { phase: 'focus', round: 0, endsAt: null, left: FOCUS };
const length = (p: Phase) => (p === 'focus' ? FOCUS : p === 'break' ? SHORT : LONG);

export function nextPhase(t: Timer): Timer {
  if (t.phase === 'focus') {
    const round = t.round + 1;
    const phase: Phase = round >= 4 ? 'long' : 'break';
    return { phase, round, endsAt: Date.now() + length(phase), left: length(phase) };
  }
  const round = t.phase === 'long' ? 0 : t.round;
  return { phase: 'focus', round, endsAt: Date.now() + FOCUS, left: FOCUS };
}

function load(): Timer {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) return { ...IDLE, ...(JSON.parse(raw) as Timer) };
  } catch {}
  return IDLE;
}

export function PomodoroChip() {
  const [t, setT] = useState<Timer>(IDLE);
  const [open, setOpen] = useState(false);
  const [, tick] = useState(0);

  useEffect(() => setT(load()), []);
  useEffect(() => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(t));
    } catch {}
  }, [t]);
  useEffect(() => {
    if (!t.endsAt) return;
    const id = window.setInterval(() => {
      tick((n) => n + 1);
      if (t.endsAt && Date.now() >= t.endsAt) {
        setT((cur) => nextPhase(cur));
        try {
          navigator.vibrate?.(200);
        } catch {}
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [t.endsAt]);

  const running = !!t.endsAt;
  const left = running && t.endsAt ? Math.max(0, t.endsAt - Date.now()) : t.left;
  const mm = Math.floor(left / 60_000);
  const ss = Math.floor((left % 60_000) / 1000);
  const label = `${mm}:${String(ss).padStart(2, '0')}`;
  const icon = t.phase === 'focus' ? '🍅' : t.phase === 'long' ? '🛌' : '☕';

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={cx(
          'flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold backdrop-blur-xl transition',
          running ? 'border-rose-200/50 bg-rose-400/25 text-rose-50' : 'border-white/20 bg-slate-900/40 text-white/85 hover:bg-white/10',
        )}
      >
        <span aria-hidden>{icon}</span>
        {running || t.round > 0 || t.left !== FOCUS ? label : 'Focus timer'}
        <span className="flex gap-0.5" aria-label={`${t.round} of 4 focus rounds`}>
          {[0, 1, 2, 3].map((i) => (
            <i key={i} className={cx('block size-1.5 rounded-full', i < t.round ? 'bg-rose-200' : 'bg-white/25')} />
          ))}
        </span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96 }}
            className="absolute right-0 z-20 mt-2 w-64 rounded-3xl border border-white/20 bg-slate-900/90 p-3 text-white shadow-xl backdrop-blur-xl"
          >
            <p className="text-sm font-bold">
              {t.phase === 'focus' ? 'Focus 25 min' : t.phase === 'break' ? 'Break 5 min — stretch!' : 'Long break 25 min 🎉'}
            </p>
            <p className="mt-0.5 text-xs text-white/70">Pomodoro: 25 min focus, 5 min break. After 4 rounds take a 20–30 min break.</p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                className="flex-1 rounded-full bg-gradient-to-r from-rose-300 to-orange-300 px-3 py-1.5 text-sm font-bold text-slate-900"
                onClick={() =>
                  setT((cur) => (cur.endsAt ? { ...cur, endsAt: null, left: Math.max(0, cur.endsAt - Date.now()) } : { ...cur, endsAt: Date.now() + cur.left }))
                }
              >
                {running ? 'Pause' : 'Start'}
              </button>
              <button type="button" className="rounded-full border border-white/25 px-3 py-1.5 text-sm" onClick={() => setT((cur) => nextPhase({ ...cur, endsAt: null }))}>
                Skip
              </button>
              <button type="button" className="rounded-full border border-white/25 px-3 py-1.5 text-sm" onClick={() => setT(IDLE)}>
                Reset
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
