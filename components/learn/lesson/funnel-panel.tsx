'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import type { FunnelStage, JudgeVerdict, Lesson, SourceRef } from '@/lib/learn/types';
import { cx, GlassCard } from './glass';

type LessonWithExtras = Lesson & { sourceFunnel?: FunnelStage[] };

/** "200 → 80 → 60 → 40 → 20 → 1" */
export function funnelPath(stages: FunnelStage[]): string {
  return stages.map((s) => s.kept).join(' → ');
}

/** Collapsible "How we picked this video" panel for the watch step. */
export function HowWePicked({ lesson }: { lesson: LessonWithExtras }) {
  const [open, setOpen] = useState(false);
  const stages = lesson.funnel ?? [];
  if (!stages.length) return null;
  const max = Math.max(1, ...stages.map((s) => s.kept + (s.stage === 1 ? s.dropped : 0)));
  return (
    <GlassCard className="p-0 sm:p-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 rounded-3xl px-4 py-3 text-left sm:px-6"
      >
        <span className="min-w-0">
          <span className="block text-sm font-semibold">🔎 How we picked this video</span>
          <span className="block truncate text-xs text-white/65">
            {funnelPath(stages)} videos
            {lesson.funnelDemo ? ' · demo run on sample data' : ''}
          </span>
        </span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} className="shrink-0 text-white/70" aria-hidden>
          ▾
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-3 px-4 pb-4 sm:px-6 sm:pb-6">
              {lesson.funnelDemo && (
                <p className="rounded-xl border border-amber-200/30 bg-amber-300/10 px-3 py-2 text-xs text-amber-50">
                  The live YouTube search is offline, so this shows how the filters work on sample data.
                </p>
              )}
              <ol className="flex flex-col gap-2.5">
                {stages.map((s) => (
                  <StageRow key={s.stage} stage={s} max={max} />
                ))}
              </ol>
              {lesson.judge && <JudgeNotes judge={lesson.judge} />}
              {!!lesson.sourceFunnel?.length && lesson.sourceFunnel[0].kept > 0 && (
                <p className="text-xs text-white/60">
                  Reading list: {funnelPath(lesson.sourceFunnel)} open-access papers (OpenAlex + Semantic Scholar).
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </GlassCard>
  );
}

function StageRow({ stage, max }: { stage: FunnelStage; max: number }) {
  const [more, setMore] = useState(false);
  const pct = Math.max(4, Math.round((stage.kept / max) * 100));
  return (
    <li className="rounded-2xl border border-white/10 bg-white/5 p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-semibold">
          <span className="mr-1.5 text-cyan-200">{stage.stage}.</span>
          {stage.label}
        </p>
        <p className="shrink-0 text-xs tabular-nums text-white/70">
          <span className="font-bold text-white">{stage.kept}</span> kept · {stage.dropped} cut
        </p>
      </div>
      <div className="mt-1.5 h-1.5 rounded-full bg-white/10">
        <div className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-sky-400" style={{ width: `${pct}%` }} />
      </div>
      {stage.rule && <p className="mt-1.5 text-xs text-white/65">{stage.rule}</p>}
      {stage.examplesDropped.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setMore((m) => !m)}
            className="mt-1 text-xs font-medium text-cyan-200 underline-offset-2 hover:underline"
          >
            {more ? 'Hide examples' : 'Why some were cut'}
          </button>
          {more && (
            <ul className="mt-1 flex flex-col gap-1 text-xs text-white/70">
              {stage.examplesDropped.map((e) => (
                <li key={e} className="break-words">
                  ✂️ {e}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </li>
  );
}

function JudgeNotes({ judge }: { judge: JudgeVerdict }) {
  return (
    <div className="rounded-2xl border border-emerald-200/30 bg-emerald-300/10 p-3">
      <p className="text-sm font-semibold">
        🎬 Gemini watched it: {judge.score}/100 for our test learners
      </p>
      <p className="mt-1 text-xs text-white/75">{judge.summary}</p>
      <ul className="mt-2 grid gap-2 sm:grid-cols-3">
        {judge.personas.map((p) => (
          <li key={p.persona} className="rounded-xl bg-white/5 p-2 text-xs">
            <p className="font-semibold">{p.persona}</p>
            <p className="text-white/60">
              hooked {p.engagement} · goal {p.goalReach} · steps {p.showsSteps}
            </p>
            <p className="mt-1 text-white/80">“{p.note}”</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "Read deeper" list of open-access papers. */
export function ReadDeeper({ sources, className }: { sources?: SourceRef[]; className?: string }) {
  if (!sources?.length) return null;
  return (
    <GlassCard className={cx('flex flex-col gap-3', className)}>
      <div>
        <h3 className="text-base font-semibold">📚 Read deeper</h3>
        <p className="text-xs text-white/65">Free, open-access research we used to check the tips and questions.</p>
      </div>
      <ul className="flex flex-col gap-2">
        {sources.map((s) => (
          <li key={s.id} className="rounded-2xl border border-white/10 bg-white/5 p-3">
            <a href={s.pdfUrl ?? s.url} target="_blank" rel="noreferrer" className="text-sm font-semibold text-cyan-100 hover:underline">
              {s.title} ↗
            </a>
            <p className="mt-0.5 text-xs text-white/60">
              {[s.venue, s.year, s.citations ? `${s.citations.toLocaleString('en-US')} citations` : null, s.pdfUrl ? 'PDF' : null]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {s.abstract && <p className="mt-1 line-clamp-2 text-xs text-white/75">{s.abstract}</p>}
          </li>
        ))}
      </ul>
    </GlassCard>
  );
}
