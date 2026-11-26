'use client';

import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { CATEGORY_LABELS, formatTargetTime } from '@/lib/learn/skills';
import type { Skill } from '@/lib/learn/types';
import { cn } from './cn';

export function SkillCard({
  skill,
  index = 0,
  className,
}: {
  skill: Skill;
  index?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 24, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        delay: reduce ? 0 : 0.04 * index,
        type: 'spring',
        stiffness: 260,
        damping: 22,
      }}
      whileHover={
        reduce ? undefined : { y: -6, rotate: index % 2 ? 0.6 : -0.6 }
      }
      whileTap={reduce ? undefined : { scale: 0.97 }}
      className={cn('h-full', className)}
    >
      <Link
        href={`/learn/${skill.slug}`}
        className="dd-skill-card group flex h-full flex-col gap-3 p-4 sm:p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <span className="dd-skill-emoji" aria-hidden="true">
            {skill.emoji}
          </span>
          <span className="dd-chip">{CATEGORY_LABELS[skill.category]}</span>
        </div>
        <div className="flex flex-1 flex-col gap-1">
          <h3 className="text-base font-semibold leading-snug text-[var(--dd-text)] sm:text-lg">
            {skill.title}
          </h3>
          <p className="text-sm leading-relaxed text-[var(--dd-muted)]">
            {skill.description}
          </p>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-[var(--dd-muted)]">
            ⏱ {formatTargetTime(skill.targetHours)}
          </span>
          <span className="dd-dive-cta">
            Dive in
            <span aria-hidden="true" className="dd-dive-arrow">
              ↓
            </span>
          </span>
        </div>
      </Link>
    </motion.div>
  );
}
