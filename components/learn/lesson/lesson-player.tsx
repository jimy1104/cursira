'use client';

import { motion } from 'framer-motion';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { emitOcean } from '@/lib/learn/ocean-events';
import { getSampleSkill } from '@/lib/learn/skills';
import type { Attempt, Lesson, Question, Skill } from '@/lib/learn/types';
import { DoneStep } from './done-step';
import { GlassCard, PrimaryButton } from './glass';
import { PodcastStep } from './podcast-step';
import { PracticeStep } from './practice-step';
import { ProjectStep } from './project-step';
import { sampleLesson } from './sample-lesson';
import { type StepId, Stepper, stepsFor } from './stepper';
import { VideoStep } from './video-step';
import { PomodoroChip } from '@/components/learn/tutor/pomodoro-chip';
import { TeachStep } from '@/components/learn/tutor/teach-step';
import { wordBank } from './utils';

function isLesson(value: unknown): value is Lesson {
  const l = value as Lesson;
  return (
    !!l &&
    typeof l === 'object' &&
    typeof l.video?.youtubeId === 'string' &&
    Array.isArray(l.keyPoints) &&
    Array.isArray(l.checkpoints) &&
    Array.isArray(l.practice)
  );
}

function titleFromSlug(slug: string) {
  return slug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'unavailable'; reason: string; quota: boolean }
  | { status: 'ready'; lesson: Lesson; isSample: boolean };

export function LessonPlayer({
  slug,
  title: titleProp,
  resumeTeach = false,
}: {
  slug: string;
  title?: string;
  /** "Continue later" deep link (?step=teach): open straight on Teach Valko. */
  resumeTeach?: boolean;
}) {
  const title = titleProp || titleFromSlug(slug);
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    void attempt; // re-run on retry
    setLoad({ status: 'loading' });
    let cancelled = false;
    const ctrl = new AbortController();
    // Picking a video can take a while the first time (then it's cached).
    const timeout = window.setTimeout(() => ctrl.abort(), 150_000);
    const params = new URLSearchParams({ slug, title });
    fetch(`/api/lesson?${params}`, { signal: ctrl.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: unknown = await res.json();
        const lesson =
          data && typeof data === 'object' && 'lesson' in data
            ? (data as { lesson: unknown }).lesson
            : data;
        if (!isLesson(lesson)) throw new Error('Bad lesson payload');
        const meta = lesson as Lesson & { mock?: boolean; mockReason?: string };
        if (meta.mock) {
          // Never show an unrelated placeholder video as if it were the lesson.
          const reason = meta.mockReason ?? '';
          if (!cancelled)
            setLoad({ status: 'unavailable', reason, quota: /quota|429|403/i.test(reason) });
          return;
        }
        if (!cancelled) setLoad({ status: 'ready', lesson, isSample: false });
      })
      .catch(() => {
        if (!cancelled) setLoad({ status: 'error' });
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      ctrl.abort();
    };
  }, [slug, title, attempt]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 pb-16 pt-4 sm:pt-8">
      <header className="flex items-center gap-3 text-white">
        <Link
          href="/deep-dive"
          aria-label="Back to skills"
          className="flex size-10 shrink-0 items-center justify-center rounded-full border border-white/20 bg-slate-900/40 backdrop-blur-xl transition hover:bg-white/15"
        >
          ←
        </Link>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-widest text-cyan-200 drop-shadow">
            Cursito
          </p>
          <h1 className="truncate text-xl font-bold drop-shadow sm:text-2xl">
            {title}
          </h1>
        </div>
      </header>

      {load.status === 'loading' ? (
        <LoadingCard />
      ) : load.status === 'unavailable' ? (
        <GlassCard className="flex flex-col items-center gap-4 py-10 text-center">
          <p className="text-4xl" aria-hidden>
            🌙
          </p>
          <p className="text-lg font-semibold">
            {load.quota
              ? 'Valko used up today’s video searches.'
              : 'We couldn’t find a good video for this skill yet.'}
          </p>
          <p className="max-w-sm text-sm text-white/70">
            {load.quota
              ? 'YouTube gives us a daily search budget. New skills will be ready after it resets (around midnight in California). Skills you’ve already opened still work.'
              : 'Try again in a little while, or start with the sample CPR lesson.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              href="/deep-dive"
              className="rounded-full bg-cyan-300 px-5 py-2 text-sm font-bold text-slate-950"
            >
              Pick another skill
            </Link>
            <button
              type="button"
              className="rounded-full border border-white/25 px-5 py-2 text-sm font-semibold text-white/90 hover:bg-white/10"
              onClick={() =>
                setLoad({
                  status: 'ready',
                  lesson: { ...sampleLesson, skillSlug: slug },
                  isSample: true,
                })
              }
            >
              Try the sample CPR lesson
            </button>
          </div>
        </GlassCard>
      ) : load.status === 'error' ? (
        <GlassCard className="flex flex-col items-center gap-4 py-10 text-center">
          <p className="text-lg font-semibold">
            The video search is taking too long.
          </p>
          <p className="max-w-sm text-sm text-white/70">
            Try again — once a skill has been found it loads instantly. Or
            start with our sample CPR lesson.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <PrimaryButton onClick={() => setAttempt((a) => a + 1)}>
              Try again
            </PrimaryButton>
            <button
              type="button"
              className="rounded-full border border-white/25 px-5 py-2 text-sm font-semibold text-white/90 hover:bg-white/10"
              onClick={() =>
                setLoad({
                  status: 'ready',
                  lesson: { ...sampleLesson, skillSlug: slug },
                  isSample: true,
                })
              }
            >
              Use the sample lesson
            </button>
          </div>
        </GlassCard>
      ) : (
        <LessonFlow
          key={load.lesson.video.youtubeId}
          lesson={load.lesson}
          title={title}
          isSample={load.isSample}
          skill={getSampleSkill(slug)}
          resumeTeach={resumeTeach}
        />
      )}
    </div>
  );
}

function LessonFlow({
  lesson,
  title,
  isSample,
  skill,
  resumeTeach,
}: {
  lesson: Lesson;
  title: string;
  isSample: boolean;
  skill?: Skill;
  resumeTeach?: boolean;
}) {
  const steps = useMemo(() => stepsFor(!!skill?.project), [skill]);
  const [step, setStep] = useState<StepId>(resumeTeach ? 'teach' : 'watch');
  const [reached, setReached] = useState(() => (resumeTeach ? steps.findIndex((s) => s.id === 'teach') : 0));
  const [results, setResults] = useState<Record<string, boolean>>({});
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [replay, setReplay] = useState(0);
  const [mastered, setMastered] = useState(false);
  const distractors = useMemo(() => wordBank(lesson), [lesson]);
  const onMastered = useCallback(() => setMastered(true), []);

  const goTo = useCallback(
    (target: StepId) => {
      // Done stays locked until Valko has been taught (≥ 90% mastery).
      const id: StepId = target === 'done' && !mastered ? 'teach' : target;
      const idx = steps.findIndex((s) => s.id === id);
      setReached((r) => Math.max(r, idx));
      setStep(id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [steps, mastered],
  );

  const onAnswer = useCallback((q: Question, correct: boolean) => {
    setResults((r) => (q.id in r ? r : { ...r, [q.id]: correct }));
    setAttempts((a) => [
      ...a,
      { questionId: q.id, correct, answeredAt: new Date().toISOString() },
    ]);
    emitOcean(correct ? 'correct' : 'wrong');
  }, []);

  const replayGames = () => {
    setResults((r) => {
      const next = { ...r };
      for (const q of lesson.practice) delete next[q.id];
      return next;
    });
    setReplay((n) => n + 1);
    setStep('practice');
  };

  return (
    <>
      <div className="flex justify-end">
        <PomodoroChip />
      </div>
      <Stepper steps={steps} current={step} reached={reached} onSelect={setStep} locked={mastered ? [] : ['done']} />
      {isSample && (
        <p className="rounded-full border border-amber-200/30 bg-amber-300/15 px-4 py-1.5 text-center text-xs text-amber-50 backdrop-blur">
          Showing a sample lesson while the live curator is offline.
        </p>
      )}
              <motion.section
          key={step}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
        >
          {step === 'watch' && (
            <VideoStep
              lesson={lesson}
              results={results}
              distractors={distractors}
              onAnswer={onAnswer}
              onContinue={() => goTo('practice')}
            />
          )}
          {step === 'practice' && (
            <PracticeStep
              key={replay}
              lesson={lesson}
              results={results}
              distractors={distractors}
              onAnswer={onAnswer}
              onContinue={() => goTo(skill?.project ? 'project' : 'teach')}
              continueLabel={skill?.project ? 'Your turn →' : 'Teach Valko →'}
            />
          )}
          {step === 'project' && skill?.project && (
            <ProjectStep
              lesson={lesson}
              skill={skill}
              onContinue={() => goTo('teach')}
            />
          )}
          {step === 'teach' && (
            <TeachStep
              lesson={lesson}
              title={title}
              skill={skill}
              onMastered={onMastered}
              onContinue={() => goTo('listen')}
            />
          )}
          {step === 'listen' && (
            <PodcastStep lesson={lesson} onContinue={() => goTo('done')} />
          )}
          {step === 'done' && (
            <DoneStep
              lesson={lesson}
              title={title}
              attempts={attempts}
              onReplay={replayGames}
            />
          )}
        </motion.section>
    </>
  );
}

function LoadingCard() {
  return (
    <GlassCard className="flex flex-col items-center gap-4 py-12 text-center">
      <div className="relative h-16 w-16" aria-hidden>
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="absolute bottom-0 left-1/2 size-4 -translate-x-1/2 rounded-full border-2 border-cyan-200/80"
            animate={{ y: [-0, -56], opacity: [0, 1, 0], x: [0, i % 2 ? 8 : -8] }}
            transition={{
              duration: 1.8,
              delay: i * 0.6,
              repeat: Number.POSITIVE_INFINITY,
            }}
          />
        ))}
      </div>
      <p className="text-lg font-semibold">Diving for the best video…</p>
      <p className="max-w-sm text-sm text-white/70">
        We are checking views, comments and length to pick the clearest
        explanation, then building your games. The first time can take up to a
        minute.
      </p>
    </GlassCard>
  );
}
