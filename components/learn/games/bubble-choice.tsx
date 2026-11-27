'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useMemo, useState } from 'react';
import { cx } from '@/components/learn/lesson/glass';
import type { GameProps } from './types';

const BUBBLE_TINTS = [
  'from-cyan-300/50 to-sky-500/30',
  'from-teal-300/50 to-emerald-500/30',
  'from-indigo-300/50 to-blue-500/30',
  'from-fuchsia-300/40 to-violet-500/30',
  'from-amber-200/40 to-orange-400/30',
];

/** Multiple choice as floating bubbles: tap one to pop it. */
export function BubbleChoice({
  question,
  onAnswer,
  compact,
}: GameProps<'multiple-choice'>) {
  const [picked, setPicked] = useState<number | null>(null);
  // Random float timings, stable for the lifetime of this question.
  const floats = useMemo(
    () =>
      question.options.map(() => ({
        delay: Math.random() * 1.2,
        duration: 2.6 + Math.random() * 1.6,
        drift: 4 + Math.random() * 6,
      })),
    [question.id],
  );

  const pick = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    onAnswer(i === question.answerIndex);
  };

  return (
    <div>
      <p
        className={cx(
          'mb-4 font-semibold leading-snug',
          compact ? 'text-base' : 'text-lg sm:text-xl',
        )}
      >
        {question.prompt}
      </p>
      <div
        className={cx(
          'grid gap-3',
          question.options.length > 2 ? 'sm:grid-cols-2' : 'grid-cols-1',
        )}
      >
        {question.options.map((option, i) => {
          const isPicked = picked === i;
          const isAnswer = i === question.answerIndex;
          const revealed = picked !== null;
          const f = floats[i];
          return (
            <motion.button
              type="button"
              key={`${question.id}-${option}`}
              onClick={() => pick(i)}
              disabled={revealed}
              aria-pressed={isPicked}
              initial={{ opacity: 0, scale: 0.6, y: 20 }}
              animate={
                revealed
                  ? isPicked
                    ? {
                        opacity: 1,
                        scale: [1, 1.18, 1],
                        y: 0,
                        x: isAnswer ? 0 : [0, -8, 8, -6, 6, 0],
                      }
                    : { opacity: isAnswer ? 1 : 0.35, scale: 1, y: 0 }
                  : {
                      opacity: 1,
                      scale: 1,
                      y: [0, -f.drift, 0],
                    }
              }
              transition={
                revealed
                  ? { duration: 0.45 }
                  : {
                      opacity: { duration: 0.3, delay: i * 0.06 },
                      scale: {
                        type: 'spring',
                        stiffness: 260,
                        damping: 16,
                        delay: i * 0.06,
                      },
                      y: {
                        duration: f.duration,
                        delay: f.delay,
                        repeat: Number.POSITIVE_INFINITY,
                        ease: 'easeInOut',
                      },
                    }
              }
              whileHover={revealed ? undefined : { scale: 1.04 }}
              whileTap={revealed ? undefined : { scale: 0.9 }}
              className={cx(
                'relative min-h-14 min-w-0 overflow-hidden break-words border bg-gradient-to-br px-5 py-3 text-left text-sm font-medium shadow-[inset_0_2px_12px_rgba(255,255,255,0.35)] sm:text-base',
                option.length > 45 ? 'rounded-3xl' : 'rounded-full',
                BUBBLE_TINTS[i % BUBBLE_TINTS.length],
                revealed && isAnswer
                  ? 'border-emerald-300 ring-2 ring-emerald-300/70'
                  : revealed && isPicked
                    ? 'border-rose-300 ring-2 ring-rose-300/60'
                    : 'border-white/30',
              )}
            >
              {/* glossy highlight, like a soap bubble */}
              <span className="pointer-events-none absolute left-4 top-1.5 h-2 w-10 rounded-full bg-white/50 blur-[1px]" />
              <span className="relative">{option}</span>
              <AnimatePresence>
                {isPicked && (
                  <motion.span
                    key="pop"
                    className="pointer-events-none absolute inset-0 rounded-full border-2 border-white/80"
                    initial={{ scale: 0.8, opacity: 1 }}
                    animate={{ scale: 1.6, opacity: 0 }}
                    transition={{ duration: 0.6 }}
                  />
                )}
              </AnimatePresence>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
