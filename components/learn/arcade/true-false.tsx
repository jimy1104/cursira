'use client';

import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { cx } from '@/components/learn/lesson/glass';
import { toTrueFalseRounds } from '@/lib/learn/games/adapters';
import { Burst, DomShell, ScorePill, Shake, useKeys } from './dom-shell';
import { type PlayProps, useRounds } from './play';
import type { Summary } from './stage';
import { TfArt } from './thumbs';

/* ------------------------------------------------------------------ */
/* Riptide: true-or-false speed round. Statements rush in on the        */
/* current; flick them left (false) or right (true) before the clock    */
/* runs out. The streak makes the current faster — and the points juicier. */
/* ------------------------------------------------------------------ */

const LINES = [0, 1, 2, 3, 4, 5, 6, 7, 8];

export function TrueFalse(props: PlayProps) {
  const [summary, setSummary] = useState<Summary | null>(null);
  return (
    <DomShell
      title="Riptide"
      tagline="True or false — fast! Swipe or use the arrow keys. Keep a streak and the current speeds up."
      art={<TfArt />}
      accent="from-emerald-300 to-cyan-300"
      bg="bg-gradient-to-br from-[#0d6b8a] via-[#08466b] to-[#041a33]"
      help={[
        { keys: '←', touch: 'Swipe left', what: 'FALSE' },
        { keys: '→', touch: 'Swipe right', what: 'TRUE' },
      ]}
      summary={summary}
      onDone={props.onDone}
    >
      <Current {...props} onFinish={setSummary} />
    </DomShell>
  );
}

function Current(props: PlayProps & { onFinish: (s: Summary) => void }) {
  const { rounds, report, settle } = useRounds(props, (q, pool, rng) => toTrueFalseRounds(q, pool, rng));
  const [idx, setIdx] = useState(0);
  const [streak, setStreak] = useState(0);
  const [score, setScore] = useState(0);
  const [verdict, setVerdict] = useState<null | { ok: boolean; said: boolean }>(null);
  const [shake, setShake] = useState(0);
  const [burst, setBurst] = useState(0);
  const limit = Math.max(4, 9 - streak * 0.6);
  const [left, setLeft] = useState(limit);
  const scoreRef = useRef(0);
  scoreRef.current = score;
  const round = rounds[idx];

  useEffect(() => {
    if (verdict || !round) return;
    const id = window.setInterval(() => setLeft((l) => Math.max(0, l - 0.1)), 100);
    return () => window.clearInterval(id);
  }, [verdict, round]);

  useEffect(() => {
    if (left <= 0 && !verdict && round) answer(!round.truth);
  });

  // Auto-advance after the verdict flash.
  useEffect(() => {
    if (!verdict) return;
    const id = window.setTimeout(
      () => {
        if (idx + 1 >= rounds.length) {
          const { correct, total } = settle();
          props.onFinish({ score: scoreRef.current, correct, total });
          return;
        }
        setIdx((i) => i + 1);
        setVerdict(null);
        setLeft(Math.max(4, 9 - (verdict.ok ? streak : 0) * 0.6));
      },
      verdict.ok ? 900 : 2200,
    );
    return () => window.clearTimeout(id);
  }, [verdict]);

  const answer = (said: boolean) => {
    if (!round || verdict) return;
    const ok = said === round.truth;
    report(round, ok);
    setVerdict({ ok, said });
    if (ok) {
      setStreak((s) => s + 1);
      setScore((s) => s + Math.round(50 + left * 15 + streak * 20));
      setBurst((b) => b + 1);
    } else {
      setStreak(0);
      setShake((s) => s + 1);
    }
  };

  useKeys((e) => {
    if (e.code === 'ArrowLeft' || e.key.toLowerCase() === 'f') {
      e.preventDefault();
      answer(false);
    }
    if (e.code === 'ArrowRight' || e.key.toLowerCase() === 't') {
      e.preventDefault();
      answer(true);
    }
  });

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x > 80) answer(true);
    else if (info.offset.x < -80) answer(false);
  };

  if (!round) return null;
  const speed = Math.min(1, streak / 8);

  return (
    <Shake trigger={shake} className="relative flex min-h-[30rem] flex-col gap-3 overflow-hidden p-3 sm:p-5">
      {/* Current lines */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        {LINES.map((i) => (
          <motion.span
            key={`line${i}`}
            className="absolute h-0.5 rounded-full bg-white/25"
            style={{ top: `${8 + i * 11}%`, width: `${18 + (i % 3) * 10}%` }}
            animate={{ x: ['-30%', '520%'] }}
            transition={{ duration: 2.4 - speed * 1.4 + (i % 4) * 0.3, repeat: Number.POSITIVE_INFINITY, ease: 'linear', delay: i * 0.2 }}
          />
        ))}
      </div>
      <div className="relative z-10 flex items-center justify-between">
        <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-widest">
          {idx + 1}/{rounds.length}
        </span>
        <div className="flex items-center gap-2">
          {streak >= 2 && (
            <motion.span
              key={streak}
              initial={{ scale: 1.6 }}
              animate={{ scale: 1 }}
              className="rounded-full bg-gradient-to-r from-amber-300 to-rose-400 px-2.5 py-1 text-xs font-black text-slate-900"
            >
              🌊 {streak} streak
            </motion.span>
          )}
          <ScorePill score={score} />
        </div>
      </div>
      <div className="relative z-10 h-2 overflow-hidden rounded-full bg-white/10">
        <div className={cx('h-full rounded-full', left < 2.5 ? 'bg-rose-400' : 'bg-cyan-200')} style={{ width: `${(left / limit) * 100}%` }} />
      </div>
      <div className="relative z-10 flex flex-1 items-center justify-center">
        <AnimatePresence mode="popLayout">
          <motion.div
            key={round.id}
            drag={verdict ? false : 'x'}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.8}
            onDragEnd={onDragEnd}
            initial={{ x: -400, rotate: -12, opacity: 0 }}
            animate={
              verdict
                ? { x: verdict.said ? 60 : -60, rotate: verdict.said ? 6 : -6, opacity: 1 }
                : { x: 0, rotate: 0, opacity: 1 }
            }
            exit={{ x: verdict?.said ? 500 : -500, opacity: 0, rotate: verdict?.said ? 20 : -20 }}
            transition={{ type: 'spring', stiffness: 200, damping: 20 }}
            className={cx(
              'relative w-full max-w-md cursor-grab touch-pan-y select-none rounded-3xl border-4 bg-white p-6 text-center text-slate-900 shadow-2xl active:cursor-grabbing',
              !verdict ? 'border-white' : verdict.ok ? 'border-emerald-400' : 'border-rose-400',
            )}
          >
            <p className="text-xs font-black uppercase tracking-widest text-slate-400">True or false?</p>
            <p className="mt-2 text-lg font-extrabold leading-snug sm:text-xl">{round.statement}</p>
            {verdict && (
              <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="mt-3">
                <span className={cx('rounded-full px-3 py-1 text-sm font-black', verdict.ok ? 'bg-emerald-300' : 'bg-rose-300')}>
                  {verdict.ok ? 'Correct!' : `Nope — it’s ${round.truth ? 'TRUE' : 'FALSE'}`}
                </span>
                {!verdict.ok && <p className="mt-2 text-xs text-slate-600">✔ {round.fact}</p>}
              </motion.div>
            )}
            {burst > 0 && verdict?.ok && <Burst key={burst} count={14} />}
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="relative z-10 grid grid-cols-2 gap-3">
        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={() => answer(false)}
          disabled={!!verdict}
          className="min-h-16 rounded-2xl bg-gradient-to-br from-rose-400 to-rose-500 text-xl font-black text-white shadow-lg disabled:opacity-50"
        >
          ← FALSE
        </motion.button>
        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={() => answer(true)}
          disabled={!!verdict}
          className="min-h-16 rounded-2xl bg-gradient-to-br from-emerald-300 to-emerald-400 text-xl font-black text-slate-900 shadow-lg disabled:opacity-50"
        >
          TRUE →
        </motion.button>
      </div>
    </Shake>
  );
}
