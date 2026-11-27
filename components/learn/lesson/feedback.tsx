'use client';

import { motion } from 'framer-motion';
import type { Question } from '@/lib/learn/types';
import { cx } from './glass';
import { answerText } from './utils';

const CHEERS = [
  'Nailed it!',
  'Spot on!',
  'Smooth sailing!',
  'You got it!',
  'Making waves!',
];
const KIND_WORDS = [
  'Almost there',
  'Good try',
  'Nice attempt',
  'Close one',
];

function pick(list: string[], seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}

/** "Evaluated" feedback — never a score. */
export function Feedback({
  question,
  correct,
  keyPoint,
  className,
}: {
  question: Question;
  correct: boolean;
  keyPoint?: string;
  className?: string;
}) {
  return (
    <motion.div
      role="status"
      initial={{ opacity: 0, y: 14, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 22 }}
      className={cx(
        'relative overflow-hidden rounded-2xl border p-4',
        correct
          ? 'border-emerald-300/50 bg-emerald-400/15'
          : 'border-amber-200/40 bg-amber-300/10',
        className,
      )}
    >
      {correct && <Sparkles />}
      <p className="flex items-center gap-2 text-base font-bold">
        <span aria-hidden className="text-xl">
          {correct ? '🎉' : '🌊'}
        </span>
        {correct
          ? pick(CHEERS, question.id)
          : `${pick(KIND_WORDS, question.id)} — here's the answer`}
      </p>
      {!correct && (
        <p className="mt-2 text-sm text-white/90">
          <span className="font-semibold text-amber-100">Answer: </span>
          {answerText(question)}
        </p>
      )}
      {'explanation' in question && question.explanation && (
        <p className="mt-2 text-sm text-white/85">
          <span className="font-semibold text-cyan-100">Why: </span>
          {question.explanation}
        </p>
      )}
      {keyPoint && !('explanation' in question && question.explanation) && (
        <p className="mt-2 text-sm text-white/75">
          <span className="font-semibold text-cyan-100">Key point: </span>
          {keyPoint}
        </p>
      )}
    </motion.div>
  );
}

const SPARKS = [
  { x: '8%', d: 0 },
  { x: '22%', d: 0.1 },
  { x: '38%', d: 0.05 },
  { x: '55%', d: 0.15 },
  { x: '70%', d: 0.02 },
  { x: '86%', d: 0.12 },
];

function Sparkles() {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {SPARKS.map((s) => (
        <motion.span
          key={s.x}
          className="absolute bottom-0 size-2 rounded-full bg-cyan-200/80"
          style={{ left: s.x }}
          initial={{ y: 0, opacity: 0 }}
          animate={{ y: -70, opacity: [0, 1, 0] }}
          transition={{ duration: 1.1, delay: s.d }}
        />
      ))}
    </div>
  );
}
