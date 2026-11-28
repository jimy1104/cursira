'use client';

import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { cx } from '@/components/learn/lesson/glass';
import type { ChoiceRound } from '@/lib/learn/games/adapters';
import { Burst, useKeys } from './dom-shell';
import { ANSWER_COLORS, LETTERS } from './engine';

/** Pop-up question card with coloured answer tiles (keys 1–4 / A–D). */
export function ChoicePanel({
  round,
  badge,
  seconds = 0,
  onResult,
  onNext,
}: {
  round: ChoiceRound;
  badge?: string;
  /** 0 = no timer. */
  seconds?: number;
  onResult: (ok: boolean, timeLeft: number) => void;
  onNext: () => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const [left, setLeft] = useState(seconds);

  useEffect(() => {
    if (!seconds || picked !== null) return;
    const id = window.setInterval(() => setLeft((l) => Math.max(0, l - 0.1)), 100);
    return () => window.clearInterval(id);
  }, [seconds, picked]);

  useEffect(() => {
    if (seconds && left <= 0 && picked === null) {
      setPicked(-1);
      onResult(false, 0);
    }
  });

  const choose = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    onResult(i === round.answerIndex, left);
  };

  useKeys((e) => {
    if (picked !== null && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      onNext();
      return;
    }
    const k = e.key.toLowerCase();
    const n = '1234'.indexOf(k) >= 0 ? '1234'.indexOf(k) : 'abcd'.indexOf(k);
    if (n >= 0 && n < round.options.length) choose(n);
  });

  const ok = picked === round.answerIndex;
  return (
    <motion.div
      initial={{ scale: 0.6, opacity: 0, y: 30 }}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      exit={{ scale: 0.8, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 20 }}
      className="relative w-full max-w-xl rounded-3xl border-2 border-white/30 bg-slate-950/85 p-4 shadow-2xl backdrop-blur sm:p-5"
    >
      {badge && (
        <span className="absolute -top-3 left-4 rounded-full bg-amber-300 px-3 py-0.5 text-xs font-black text-slate-900 shadow">
          {badge}
        </span>
      )}
      {seconds > 0 && (
        <div className="mb-3 h-2 overflow-hidden rounded-full bg-white/10">
          <div
            className={cx('h-full rounded-full transition-[width] duration-100', left < 4 ? 'bg-rose-400' : 'bg-amber-300')}
            style={{ width: `${(left / seconds) * 100}%` }}
          />
        </div>
      )}
      <p className="mb-3 text-lg font-extrabold leading-snug">{round.prompt}</p>
      {round.hint && <p className="-mt-2 mb-3 text-xs text-white/60">Hint: {round.hint}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        {round.options.map((o, i) => {
          const reveal = picked !== null;
          const isAns = i === round.answerIndex;
          return (
            <motion.button
              key={`${round.id}-${o}`}
              type="button"
              disabled={reveal}
              onClick={() => choose(i)}
              whileTap={{ scale: 0.95 }}
              animate={reveal && isAns ? { scale: [1, 1.07, 1] } : reveal && picked === i ? { x: [0, -8, 8, -4, 0] } : {}}
              className={cx(
                'flex min-h-12 items-center gap-2 rounded-2xl border-2 px-3 py-2 text-left text-sm font-bold text-slate-950 sm:text-base',
                reveal && isAns ? 'border-white bg-emerald-300' : reveal && picked === i ? 'border-white bg-rose-400' : 'border-white/30',
                reveal && !isAns && picked !== i && 'opacity-40',
              )}
              style={!reveal || (!isAns && picked !== i) ? { background: ANSWER_COLORS[i % ANSWER_COLORS.length] } : undefined}
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-950/80 text-xs font-black text-white">
                {LETTERS[i]}
              </span>
              {o}
            </motion.button>
          );
        })}
      </div>
      {picked !== null && (
        <div className="mt-3 flex items-center justify-between">
          <span className={cx('font-black', ok ? 'text-emerald-300' : 'text-rose-300')}>
            {ok ? 'Correct!' : picked === -1 ? 'Time’s up!' : 'Not quite.'}
          </span>
          <button
            type="button"
            onClick={onNext}
            className="min-h-11 rounded-full bg-gradient-to-r from-cyan-300 to-sky-400 px-5 font-black text-slate-950"
          >
            Continue →
          </button>
        </div>
      )}
      {ok && <Burst />}
    </motion.div>
  );
}
