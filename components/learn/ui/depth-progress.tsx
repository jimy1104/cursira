'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { cn } from './cn';

export type DepthProgressProps = {
  /** 0 – 1 */
  value: number;
  label?: string;
  /** Show "x / y" or a percentage to the right of the label. */
  valueText?: string;
  className?: string;
  size?: 'sm' | 'md';
};

/**
 * Progress bar styled as a liquid-filled tube: animated wave crest at the
 * fill edge, rising micro-bubbles and a coral glow.
 */
export function DepthProgress({
  value,
  label,
  valueText,
  className,
  size = 'md',
}: DepthProgressProps) {
  const reduce = useReducedMotion();
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div className={cn('w-full', className)}>
      {(label || valueText) && (
        <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
          {label && (
            <span className="font-medium text-[var(--dd-text)]">{label}</span>
          )}
          <span className="tabular-nums text-[var(--dd-muted)]">
            {valueText ?? `${pct}%`}
          </span>
        </div>
      )}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={label ?? 'Progress'}
        className={cn('dd-progress', size === 'sm' ? 'h-2.5' : 'h-4')}
      >
        <motion.div
          className="dd-progress-fill"
          initial={false}
          animate={{ width: `${pct}%` }}
          transition={
            reduce
              ? { duration: 0 }
              : { type: 'spring', stiffness: 90, damping: 18 }
          }
        >
          <span className="dd-progress-wave" />
          <span className="dd-progress-bubbles" />
        </motion.div>
      </div>
    </div>
  );
}
