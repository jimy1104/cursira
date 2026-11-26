'use client';

import { motion, useReducedMotion } from 'framer-motion';
import Link from 'next/link';
import {
  type ButtonHTMLAttributes,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useCallback,
  useState,
} from 'react';
import { cn } from './cn';

type Variant = 'coral' | 'sea' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, string> = {
  coral: 'dd-btn-coral',
  sea: 'dd-btn-sea',
  ghost: 'dd-btn-ghost',
  danger: 'dd-btn-danger',
};

const SIZES: Record<Size, string> = {
  sm: 'h-9 px-3.5 text-sm gap-1.5 rounded-xl',
  md: 'h-11 px-5 text-base gap-2 rounded-2xl',
  lg: 'h-14 px-7 text-lg gap-2.5 rounded-2xl',
};

type RippleDot = { id: number; x: number; y: number; size: number };

function useRipples() {
  const [ripples, setRipples] = useState<RippleDot[]>([]);
  const add = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 2.2;
    const dot = {
      id: performance.now() + Math.random(),
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      size,
    };
    setRipples((r) => [...r.slice(-4), dot]);
    window.setTimeout(() => {
      setRipples((r) => r.filter((d) => d.id !== dot.id));
    }, 650);
  }, []);
  const nodes = ripples.map((d) => (
    <span
      key={d.id}
      className="dd-ripple"
      style={{
        left: d.x - d.size / 2,
        top: d.y - d.size / 2,
        width: d.size,
        height: d.size,
      }}
    />
  ));
  return { add, nodes };
}

function Inner({
  children,
  disabled,
}: {
  children: ReactNode;
  disabled?: boolean;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.span
      className="relative z-[1] inline-flex items-center justify-center gap-[inherit]"
      whileHover={reduce || disabled ? undefined : { y: -1 }}
      whileTap={
        reduce || disabled ? undefined : { scaleX: 1.08, scaleY: 0.86, y: 1 }
      }
      transition={{ type: 'spring', stiffness: 520, damping: 14 }}
    >
      {children}
    </motion.span>
  );
}

interface CommonProps {
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
}

export type DiveButtonProps = CommonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'>;

/**
 * Animated button: hover shimmer, press squash (spring) and click ripple.
 */
export function DiveButton({
  variant = 'coral',
  size = 'md',
  className,
  children,
  onPointerDown,
  type = 'button',
  ...rest
}: DiveButtonProps) {
  const { add, nodes } = useRipples();
  return (
    <button
      type={type}
      className={cn('dd-btn group', VARIANTS[variant], SIZES[size], className)}
      onPointerDown={(e) => {
        if (!rest.disabled) add(e);
        onPointerDown?.(e);
      }}
      {...rest}
    >
      {nodes}
      <Inner disabled={rest.disabled}>{children}</Inner>
    </button>
  );
}

export type DiveLinkButtonProps = CommonProps & {
  href: string;
  prefetch?: boolean;
  'aria-label'?: string;
};

/** Same look and feel as DiveButton, rendered as a Next.js Link. */
export function DiveLinkButton({
  variant = 'coral',
  size = 'md',
  className,
  children,
  href,
  ...rest
}: DiveLinkButtonProps) {
  const { add, nodes } = useRipples();
  return (
    <Link
      href={href}
      className={cn('dd-btn group', VARIANTS[variant], SIZES[size], className)}
      onPointerDown={add}
      {...rest}
    >
      {nodes}
      <Inner>{children}</Inner>
    </Link>
  );
}
