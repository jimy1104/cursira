'use client';

import { type HTMLMotionProps, motion, useReducedMotion } from 'framer-motion';
import { cn } from './cn';

export type GlassCardProps = HTMLMotionProps<'div'> & {
  /** Lift + glow on hover (for clickable cards). */
  interactive?: boolean;
  /** Visual tone. "deep" is darker and more opaque for long text. */
  tone?: 'default' | 'deep' | 'coral';
};

/**
 * Frosted-glass surface that sits above the ocean.
 */
export function GlassCard({
  interactive = false,
  tone = 'default',
  className,
  children,
  ...rest
}: GlassCardProps) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={cn(
        'dd-glass relative overflow-hidden rounded-3xl',
        tone === 'deep' && 'dd-glass-deep',
        tone === 'coral' && 'dd-glass-coral',
        interactive && 'dd-glass-interactive',
        className,
      )}
      whileHover={interactive && !reduce ? { y: -4, scale: 1.015 } : undefined}
      whileTap={interactive && !reduce ? { scale: 0.985 } : undefined}
      transition={{ type: 'spring', stiffness: 320, damping: 22 }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}
