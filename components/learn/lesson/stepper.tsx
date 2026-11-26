'use client';

import { motion } from 'framer-motion';
import { cx } from './glass';

export const STEPS = [
  { id: 'watch', label: 'Watch', icon: '▶' },
  { id: 'practice', label: 'Practice', icon: '🎮' },
  { id: 'listen', label: 'Listen', icon: '🎧' },
  { id: 'done', label: 'Done', icon: '🏅' },
] as const;

export type StepId = (typeof STEPS)[number]['id'];

export function Stepper({
  current,
  reached,
  onSelect,
}: {
  current: StepId;
  /** Furthest step index unlocked so far. */
  reached: number;
  onSelect: (id: StepId) => void;
}) {
  const currentIdx = STEPS.findIndex((s) => s.id === current);
  return (
    <nav aria-label="Lesson steps">
      <ol className="flex items-center gap-1 rounded-full border border-white/20 bg-slate-900/40 p-1 backdrop-blur-xl">
        {STEPS.map((step, i) => {
          const isCurrent = i === currentIdx;
          const unlocked = i <= reached;
          return (
            <li key={step.id} className="flex-1">
              <button
                type="button"
                disabled={!unlocked}
                onClick={() => onSelect(step.id)}
                aria-current={isCurrent ? 'step' : undefined}
                className={cx(
                  'relative flex h-10 w-full items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition-colors sm:text-sm',
                  isCurrent
                    ? 'text-slate-950'
                    : unlocked
                      ? 'text-white hover:bg-white/10'
                      : 'cursor-not-allowed text-white/40',
                )}
              >
                {isCurrent && (
                  <motion.span
                    layoutId="learn-step-pill"
                    className="absolute inset-0 rounded-full bg-gradient-to-r from-cyan-300 to-sky-400 shadow-md shadow-cyan-500/30"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  />
                )}
                <span className="relative" aria-hidden>
                  {i < reached && !isCurrent ? '✓' : step.icon}
                </span>
                <span className="relative">{step.label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
