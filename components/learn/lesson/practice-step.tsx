'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { ArcadePractice } from '@/components/learn/arcade/arcade-practice';
import { GAME_LABEL, QuestionGame } from '@/components/learn/games/question-game';
import type { Lesson, Question } from '@/lib/learn/types';
import { Feedback } from './feedback';
import { cx, GlassCard, PrimaryButton } from './glass';
import { findKeyPoint } from './utils';

/** Practice: "Choose your game" (arcade + party games + simulators). */
export function PracticeStep(props: {
  lesson: Lesson;
  results: Record<string, boolean>;
  distractors: string[];
  onAnswer: (q: Question, correct: boolean) => void;
  onContinue: () => void;
  continueLabel?: string;
}) {
  return (
    <ArcadePractice
      {...props}
      renderQuick={(back) => <QuickPractice {...props} onBack={back} />}
    />
  );
}

/** The classic one-question-at-a-time games, kept as "Quick mode". */
export function QuickPractice({
  lesson,
  results,
  distractors,
  onAnswer,
  onContinue,
  onBack,
  continueLabel = 'Listen to the recap →',
}: {
  continueLabel?: string;
  lesson: Lesson;
  results: Record<string, boolean>;
  distractors: string[];
  onAnswer: (q: Question, correct: boolean) => void;
  onContinue: () => void;
  onBack?: () => void;
}) {
  const games = lesson.practice;
  const firstOpen = games.findIndex((q) => !(q.id in results));
  const [index, setIndex] = useState(firstOpen === -1 ? 0 : firstOpen);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);

  if (games.length === 0) {
    return (
      <GlassCard className="text-center">
        <p className="mb-4">No practice games for this lesson — onwards!</p>
        <PrimaryButton onClick={onContinue}>Continue →</PrimaryButton>
      </GlassCard>
    );
  }

  const q = games[Math.min(index, games.length - 1)];
  const answered = q.id in results;
  const isLast = index >= games.length - 1;

  const handleAnswer = (correct: boolean) => {
    if (answered) return;
    onAnswer(q, correct);
    if (correct) {
      const next = combo + 1;
      setCombo(next);
      setBestCombo((b) => Math.max(b, next));
    } else {
      setCombo(0);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="self-start rounded-full bg-slate-900/40 px-3 py-1.5 text-xs font-semibold text-white/90 ring-1 ring-white/15 backdrop-blur hover:bg-white/15"
        >
          ← All games
        </button>
      )}
      {/* Progress pips + combo */}
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="flex flex-1 gap-1.5">
          {games.map((g, i) => (
            <span
              key={g.id}
              className={cx(
                'h-2 flex-1 rounded-full transition-colors',
                g.id in results
                  ? results[g.id]
                    ? 'bg-emerald-300'
                    : 'bg-amber-200'
                  : i === index
                    ? 'bg-cyan-200/80'
                    : 'bg-white/20',
              )}
            />
          ))}
        </div>
        <ComboBadge combo={combo} />
      </div>

              <motion.div
          key={q.id}
          initial={{ opacity: 0, x: 40, rotate: 1 }}
          animate={{ opacity: 1, x: 0, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 220, damping: 24 }}
        >
          <GlassCard>
            <p className="mb-4 inline-flex rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-cyan-100">
              Game {index + 1} of {games.length} · {GAME_LABEL[q.kind]}
            </p>
            <QuestionGame
              question={q}
              distractors={distractors}
              onAnswer={handleAnswer}
            />
            {answered && (
              <div className="mt-5 flex flex-col gap-3">
                <Feedback
                  question={q}
                  correct={results[q.id]}
                  keyPoint={
                    results[q.id] ? undefined : findKeyPoint(lesson, q)
                  }
                />
                <PrimaryButton
                  className="self-end"
                  onClick={() => (isLast ? onContinue() : setIndex(index + 1))}
                >
                  {isLast ? continueLabel : 'Next game →'}
                </PrimaryButton>
              </div>
            )}
          </GlassCard>
        </motion.div>
      {bestCombo >= 3 && (
        <p className="text-center text-xs text-white/70">
          Best streak this lesson: {bestCombo} in a row 🔥
        </p>
      )}
    </div>
  );
}

function ComboBadge({ combo }: { combo: number }) {
  return (
    <div className="relative h-9 min-w-24">
      <AnimatePresence mode="popLayout">
        <motion.div
          key={combo}
          initial={{ scale: 0.4, opacity: 0, y: 10 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 1.4, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 400, damping: 15 }}
          className={cx(
            'absolute right-0 flex h-9 items-center gap-1 rounded-full px-3 text-sm font-bold shadow-lg',
            combo >= 2
              ? 'bg-gradient-to-r from-emerald-300 to-sky-400 text-slate-950 shadow-teal-500/30'
              : 'bg-white/15 text-white/80',
          )}
          aria-live="polite"
        >
          <span aria-hidden>{combo >= 2 ? '🔥' : '🌊'}</span>
          {combo >= 2 ? `${combo}x combo` : 'Combo'}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
