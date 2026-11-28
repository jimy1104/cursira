'use client';

import { motion } from 'framer-motion';
import { cx } from '@/components/learn/lesson/glass';
import type { ConceptResult, TutorReview } from '@/lib/learn/tutor/types';
import { MASTERY_THRESHOLD } from '@/lib/learn/tutor/types';

const STATUS = {
  covered: { icon: '💖', label: 'Got it', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  partial: { icon: '🌗', label: 'Almost', cls: 'bg-amber-50 text-amber-800 border-amber-300' },
  missing: { icon: '💭', label: 'Missing', cls: 'bg-slate-100 text-slate-700 border-slate-300' },
  wrong: { icon: '🙀', label: 'Mixed up', cls: 'bg-rose-50 text-rose-800 border-rose-300' },
} as const;

/** Fish-bowl style mastery ring. */
export function MasteryRing({ value, size = 92 }: { value: number; size?: number }) {
  const r = size / 2 - 7;
  const c = 2 * Math.PI * r;
  const ok = value >= MASTERY_THRESHOLD;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`Mastery ${value}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.18)" strokeWidth={9} fill="rgba(255,255,255,0.06)" />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={ok ? '#6ee7b7' : value >= 60 ? '#fcd34d' : '#f9a8d4'}
          strokeWidth={9}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - value / 100) }}
          transition={{ duration: 1, ease: 'easeOut' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xl font-black text-white">{value}%</span>
        <span className="text-[9px] font-bold uppercase tracking-widest text-pink-100/80">{ok ? 'mastered' : `goal ${MASTERY_THRESHOLD}`}</span>
      </div>
    </div>
  );
}

export function EngineBadge({ review }: { review: Pick<TutorReview, 'engine' | 'resting'> }) {
  if (review.resting)
    return <span className="rounded-full bg-indigo-200/20 px-2.5 py-1 text-[11px] font-semibold text-indigo-100">😴 Valko is resting, using quick check</span>;
  return (
    <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white/80">
      {review.engine === 'gemini' ? '✨ Checked against the lesson by Gemini' : '⚡ Quick check against the lesson'}
    </span>
  );
}

export function ConceptChips({ concepts }: { concepts: ConceptResult[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {concepts.map((c) => {
        const s = STATUS[c.status];
        return (
          <li key={c.id} className={cx('flex items-start gap-2 rounded-2xl border px-3 py-2 text-sm', s.cls)}>
            <span aria-hidden>{s.icon}</span>
            <span className="min-w-0">
              <span className="mr-1.5 text-[10px] font-black uppercase tracking-wider opacity-70">{s.label}</span>
              {c.status === 'covered' || c.status === 'partial' ? c.text : c.status === 'wrong' ? c.text : <em className="not-italic opacity-80">{c.text}</em>}
              {c.note && <span className="mt-0.5 block text-xs opacity-80">{c.note}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function FeedbackCard({ review, core, attemptsLeft }: { review: TutorReview; core: ConceptResult[]; attemptsLeft: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="tv-sticker relative z-[1] flex flex-col gap-3 p-4 !bg-[#2a1840]/80 !text-white">
      <div className="flex items-center gap-4">
        <MasteryRing value={review.overall} />
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className="text-base font-extrabold leading-snug">{review.headline}</p>
          <p className="text-xs text-pink-50/75">
            This answer: {review.mastery}% · {review.mastered ? 'You taught Valko! 🎓' : `${attemptsLeft} tries left today`}
          </p>
          <EngineBadge review={review} />
        </div>
      </div>
      {review.corrections.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {review.corrections.map((c) => (
            <li key={c} className="rounded-2xl bg-rose-100/95 px-3 py-2 text-sm font-semibold text-rose-900">
              {c}
            </li>
          ))}
        </ul>
      )}
      {review.vague.length > 0 && (
        <div className="rounded-2xl bg-indigo-100/95 px-3 py-2 text-sm text-indigo-900">
          <p className="text-[10px] font-black uppercase tracking-wider opacity-70">Too fuzzy for a kitten 🐱</p>
          <ul className="mt-1 list-disc pl-5">
            {review.vague.map((v) => (
              <li key={v}>{v}</li>
            ))}
          </ul>
        </div>
      )}
      <details className="group" open={!review.mastered}>
        <summary className="cursor-pointer select-none text-xs font-bold uppercase tracking-widest text-pink-100/80">What Valko checked</summary>
        <div className="mt-2">
          <ConceptChips concepts={core.length ? core : review.concepts} />
        </div>
      </details>
    </motion.div>
  );
}
