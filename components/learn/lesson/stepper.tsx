'use client';

import { motion } from 'framer-motion';
import { cx } from './glass';

export const ALL_STEPS = [
  { id: 'watch', label: 'Watch', icon: '▶' },
  { id: 'practice', label: 'Practice', icon: '🎮' },
  { id: 'project', label: 'Your turn', icon: '✍️' },
  { id: 'teach', label: 'Teach Valko', icon: '🐾' },
  { id: 'listen', label: 'Listen', icon: '🎧' },
  { id: 'done', label: 'Done', icon: '🏅' },
] as const;

export type StepId = (typeof ALL_STEPS)[number]['id'];
export type StepDef = (typeof ALL_STEPS)[number];

/** Steps without "Your turn" (skills that have no project). */
export const STEPS: readonly StepDef[] = ALL_STEPS.filter((s) => s.id !== 'project');

export function stepsFor(hasProject: boolean): readonly StepDef[] {
  return hasProject ? ALL_STEPS : STEPS;
}

export function Stepper({
  current,
  reached,
  onSelect,
  steps = STEPS,
  locked = [],
}: {
  steps?: readonly StepDef[];
  /** Steps that stay locked even if reached (Done until mastery). */
  locked?: readonly StepId[];
  current: StepId;
  /** Furthest step index unlocked so far. */
  reached: number;
  onSelect: (id: StepId) => void;
}) {
  const currentIdx = steps.findIndex((s) => s.id === current);
  return (
    <nav aria-label="Lesson steps">
      <ol className="flex items-center gap-1 rounded-full border border-white/20 bg-slate-900/40 p-1 backdrop-blur-xl">
        {steps.map((step, i) => {
          const isCurrent = i === currentIdx;
          const isLocked = locked.includes(step.id);
          const unlocked = i <= reached && !isLocked;
          return (
            <li key={step.id} className="flex-1">
              <button
                type="button"
                disabled={!unlocked}
                title={isLocked ? 'Teach Valko first (90% mastery)' : undefined}
                onClick={() => onSelect(step.id)}
                aria-current={isCurrent ? 'step' : undefined}
                className={cx(
                  'relative flex h-10 w-full items-center justify-center gap-1 rounded-full px-1 text-[11px] font-semibold transition-colors sm:gap-1.5 sm:text-sm',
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
                  {isLocked ? '🔒' : i < reached && !isCurrent ? '✓' : step.icon}
                </span>
                <span
                  className={cx(
                    'relative whitespace-nowrap',
                    steps.length > 4 && !isCurrent && 'sr-only sm:not-sr-only',
                  )}
                >
                  {step.label}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
