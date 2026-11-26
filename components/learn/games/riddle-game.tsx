'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { cx, GhostButton, PrimaryButton } from '@/components/learn/lesson/glass';
import { isCloseEnough } from '@/components/learn/lesson/utils';
import type { GameProps } from './types';

/** Riddle with an optional picture and an optional hint. */
export function RiddleGame({ question, onAnswer }: GameProps<'riddle'>) {
  const [guess, setGuess] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [result, setResult] = useState<boolean | null>(null);

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!guess.trim() || result !== null) return;
    const ok = isCloseEnough(guess, question.answer);
    setResult(ok);
    onAnswer(ok);
  };

  return (
    <div>
      <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-cyan-200/90">
        <span aria-hidden>🧩</span> Riddle
      </div>
      {question.imageUrl && (
        <img
          src={question.imageUrl}
          alt="Riddle clue"
          className="mb-4 max-h-56 w-full rounded-2xl border border-white/20 object-cover"
        />
      )}
      <p className="mb-5 text-lg font-semibold italic leading-relaxed sm:text-xl">
        “{question.prompt}”
      </p>

      <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
        <motion.input
          value={guess}
          onChange={(e) => setGuess(e.target.value)}
          disabled={result !== null}
          placeholder="Your answer…"
          aria-label="Your answer"
          animate={result === false ? { x: [0, -8, 8, -5, 5, 0] } : {}}
          className={cx(
            'min-h-11 flex-1 rounded-full border bg-white/10 px-5 text-base text-white placeholder:text-white/40 outline-none focus:ring-2 focus:ring-cyan-300/60',
            result === true
              ? 'border-emerald-300'
              : result === false
                ? 'border-rose-300'
                : 'border-white/25',
          )}
        />
        <PrimaryButton
          onClick={() => submit()}
          disabled={!guess.trim() || result !== null}
        >
          Solve
        </PrimaryButton>
      </form>

      {question.hint && result === null && (
        <div className="mt-3">
          {!showHint ? (
            <GhostButton onClick={() => setShowHint(true)}>
              💡 Need a hint?
            </GhostButton>
          ) : null}
          <AnimatePresence>
            {showHint && (
              <motion.p
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl border border-amber-200/30 bg-amber-300/15 px-4 py-2 text-sm text-amber-50"
              >
                💡 {question.hint}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
