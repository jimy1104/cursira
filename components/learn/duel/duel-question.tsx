'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import type { DuelAnswer, PublicQuestion } from '@/app/(learn)/api/duel/_lib/types';

const PAIR_COLORS = [
  'bg-cyan-400/35 border-cyan-200',
  'bg-amber-400/35 border-amber-200',
  'bg-fuchsia-400/35 border-fuchsia-200',
  'bg-emerald-400/35 border-emerald-200',
  'bg-rose-400/35 border-rose-200',
];

function QuestionImage({ src }: { src?: string }) {
  if (!src) return null;
  return (
    <img
      src={src}
      alt=""
      className="mx-auto mb-4 max-h-48 w-full max-w-md rounded-2xl border border-white/20 object-contain shadow-lg"
      draggable={false}
    />
  );
}

function MultipleChoice({
  q,
  disabled,
  onAnswer,
}: {
  q: Extract<PublicQuestion, { kind: 'multiple-choice' }>;
  disabled: boolean;
  onAnswer: (a: DuelAnswer) => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {q.options.map((opt, i) => (
        <motion.button
          key={opt}
          type="button"
          disabled={disabled}
          whileHover={disabled ? undefined : { scale: 1.02 }}
          whileTap={disabled ? undefined : { scale: 0.96 }}
          onClick={() => {
            setPicked(i);
            onAnswer(i);
          }}
          className={`dd-glass dd-glass-interactive flex items-center gap-3 rounded-2xl px-4 py-4 text-left font-semibold disabled:cursor-not-allowed ${
            picked === i ? 'ring-2 ring-[var(--dd-sun)]' : ''
          } ${disabled && picked !== i ? 'opacity-60' : ''}`}
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-white/15 text-sm font-black">
            {String.fromCharCode(65 + i)}
          </span>
          {opt}
        </motion.button>
      ))}
    </div>
  );
}

function Riddle({
  q,
  disabled,
  now,
  onAnswer,
}: {
  q: Extract<PublicQuestion, { kind: 'riddle' }>;
  disabled: boolean;
  now: number;
  onAnswer: (a: DuelAnswer) => void;
}) {
  const [value, setValue] = useState('');
  const showHint = q.hint && now >= q.hintAt;
  return (
    <form
      className="mx-auto flex max-w-md flex-col items-center gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) onAnswer(value.trim());
      }}
    >
      <div className="flex flex-wrap justify-center gap-1" aria-hidden>
        {Array.from({ length: Math.min(q.letters, 24) }, (_, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
            key={i}
            className="h-1.5 w-4 rounded-full bg-white/40"
          />
        ))}
      </div>
      <div className="flex w-full gap-2">
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={disabled}
          autoFocus
          maxLength={80}
          placeholder="Type your answer…"
          aria-label="Your answer"
          className="min-w-0 flex-1 rounded-2xl border border-white/25 bg-black/25 px-4 py-3 font-semibold text-white placeholder:text-white/50 focus:border-[var(--dd-aqua)] focus:outline-none"
        />
        <button
          type="submit"
          disabled={disabled || !value.trim()}
          className="dd-btn dd-btn-coral rounded-2xl px-5"
        >
          Go!
        </button>
      </div>
      <AnimatePresence>
        {showHint && (
          <motion.p
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-sm text-[var(--dd-sun)]"
          >
            💡 Hint: {q.hint}
          </motion.p>
        )}
      </AnimatePresence>
    </form>
  );
}

function MatchPairs({
  q,
  disabled,
  onAnswer,
}: {
  q: Extract<PublicQuestion, { kind: 'match-pairs' }>;
  disabled: boolean;
  onAnswer: (a: DuelAnswer) => void;
}) {
  // links[leftIndex] = rightIndex (in shuffled order)
  const [links, setLinks] = useState<(number | null)[]>(() => q.left.map(() => null));
  const [activeLeft, setActiveLeft] = useState<number | null>(0);

  function pickRight(r: number) {
    if (disabled || activeLeft === null) return;
    const next = links.map((x) => (x === r ? null : x));
    next[activeLeft] = r;
    setLinks(next);
    const firstEmpty = next.findIndex((x) => x === null);
    setActiveLeft(firstEmpty === -1 ? null : firstEmpty);
  }

  const complete = links.every((x) => x !== null);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          {q.left.map((label, i) => {
            const linked = links[i];
            return (
              <button
                key={label}
                type="button"
                disabled={disabled}
                onClick={() => setActiveLeft(i)}
                className={`rounded-2xl border-2 px-3 py-3 text-left text-sm font-bold transition ${
                  linked !== null ? PAIR_COLORS[i % PAIR_COLORS.length] : 'border-white/20 bg-white/5'
                } ${activeLeft === i ? 'ring-2 ring-[var(--dd-sun)]' : ''}`}
              >
                {label}
              </button>
            );
          })}
        </div>
        <div className="flex flex-col gap-2">
          {q.right.map((label, r) => {
            const owner = links.indexOf(r);
            return (
              <button
                key={label}
                type="button"
                disabled={disabled}
                onClick={() => pickRight(r)}
                className={`rounded-2xl border-2 px-3 py-3 text-left text-sm transition ${
                  owner !== -1 ? PAIR_COLORS[owner % PAIR_COLORS.length] : 'border-white/20 bg-white/5 hover:bg-white/10'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>
      <button
        type="button"
        disabled={disabled || !complete}
        onClick={() => onAnswer(links as number[])}
        className="dd-btn dd-btn-coral mx-auto rounded-2xl px-8 py-3"
      >
        Lock in matches
      </button>
    </div>
  );
}

export function DuelQuestion({
  question,
  disabled,
  now,
  onAnswer,
}: {
  question: PublicQuestion;
  disabled: boolean;
  now: number;
  onAnswer: (a: DuelAnswer) => void;
}) {
  const kindLabel =
    question.kind === 'multiple-choice'
      ? 'Quick pick'
      : question.kind === 'riddle'
        ? 'Picture riddle'
        : 'Match it';
  return (
    <motion.div
      key={question.id}
      initial={{ opacity: 0, y: 24, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 22 }}
    >
      <div className="mb-2 text-center text-xs font-black uppercase tracking-[0.3em] text-[var(--dd-aqua)]">
        {kindLabel}
      </div>
      <h2 className="dd-display mb-4 text-balance text-center text-xl font-bold sm:text-2xl">
        {question.prompt}
      </h2>
      {question.kind !== 'match-pairs' && <QuestionImage src={question.imageUrl} />}
      {question.kind === 'multiple-choice' && (
        <MultipleChoice q={question} disabled={disabled} onAnswer={onAnswer} />
      )}
      {question.kind === 'riddle' && (
        <Riddle q={question} disabled={disabled} now={now} onAnswer={onAnswer} />
      )}
      {question.kind === 'match-pairs' && (
        <MatchPairs q={question} disabled={disabled} onAnswer={onAnswer} />
      )}
    </motion.div>
  );
}
