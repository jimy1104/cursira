'use client';

import { motion } from 'framer-motion';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { emitOcean } from '@/lib/learn/ocean-events';
import type { Attempt, Lesson } from '@/lib/learn/types';
import { GlassCard, GhostButton } from './glass';

type SaveState = 'saving' | 'saved' | 'offline';

export function DoneStep({
  lesson,
  title,
  attempts,
  onReplay,
}: {
  lesson: Lesson;
  title: string;
  attempts: Attempt[];
  onReplay: () => void;
}) {
  const [save, setSave] = useState<SaveState>('saving');
  const sent = useRef(false);

  useEffect(() => {
    emitOcean('complete');
    if (sent.current) return;
    sent.current = true;
    fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ skillSlug: lesson.skillSlug, attempts }),
    })
      // 404 (not deployed yet) or any failure is fine — the lesson still counts locally.
      .then((res) => setSave(res.ok ? 'saved' : 'offline'))
      .catch(() => setSave('offline'));
  }, []);

  const mastered = attempts.filter((a) => a.correct).length;

  return (
    <div className="flex flex-col gap-4">
      <GlassCard className="relative overflow-hidden text-center">
        <Confetti />
        <motion.div
          initial={{ scale: 0, rotate: -30 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 200, damping: 12 }}
          className="mx-auto mb-3 flex size-20 items-center justify-center rounded-full bg-gradient-to-br from-emerald-200 to-teal-400 text-4xl shadow-lg shadow-teal-400/40"
          aria-hidden
        >
          🏅
        </motion.div>
        <motion.h2
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="text-2xl font-bold sm:text-3xl"
        >
          Skill complete!
        </motion.h2>
        <p className="mt-1 text-white/80">
          You dove deep into <span className="font-semibold">{title}</span>.
        </p>
        <p className="mt-2 text-sm text-white/65">
          {mastered} challenges cleared along the way
          {save === 'saved' && ' · progress saved'}
          {save === 'saving' && ' · saving…'}
        </p>
      </GlassCard>

      <GlassCard>
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-widest text-cyan-200">
          What you now know
        </h3>
        <ul className="flex flex-col gap-2.5">
          {lesson.keyPoints.map((kp, i) => (
            <motion.li
              key={kp}
              initial={{ opacity: 0, x: -14 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.3 + i * 0.08 }}
              className="flex gap-3 rounded-2xl bg-white/5 p-3"
            >
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-300/30 text-xs font-bold text-emerald-50">
                ✓
              </span>
              <span className="text-sm leading-relaxed sm:text-base">{kp}</span>
            </motion.li>
          ))}
        </ul>
      </GlassCard>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <GhostButton onClick={onReplay}>↺ Replay the games</GhostButton>
        <Link
          href="/deep-dive"
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-gradient-to-r from-cyan-400 to-sky-500 px-6 py-2.5 font-semibold text-slate-950 shadow-lg shadow-cyan-500/30 transition hover:brightness-110"
        >
          Pick your next dive →
        </Link>
      </div>
    </div>
  );
}

const COLORS = ['#67e8f9', '#fcd34d', '#6ee7b7', '#f9a8d4', '#a5b4fc'];

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 0.5,
        rotate: Math.random() * 360,
        color: COLORS[i % COLORS.length],
        drift: (Math.random() - 0.5) * 80,
      })),
    [],
  );
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          className="absolute top-0 h-3 w-1.5 rounded-sm"
          style={{ left: `${p.left}%`, backgroundColor: p.color }}
          initial={{ y: -20, opacity: 1, rotate: 0 }}
          animate={{ y: 320, x: p.drift, opacity: 0, rotate: p.rotate + 360 }}
          transition={{ duration: 2.2, delay: p.delay, ease: 'easeOut' }}
        />
      ))}
    </div>
  );
}
