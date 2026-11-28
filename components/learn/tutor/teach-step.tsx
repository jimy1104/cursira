'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { emitReward, setLearner, useLearner } from '@/components/learn/avatar/use-learner';
import { GhostButton, PrimaryButton } from '@/components/learn/lesson/glass';
import { emitOcean } from '@/lib/learn/ocean-events';
import { materialFromLesson } from '@/lib/learn/tutor/material';
import type { RemedyPlan, SequenceTask, Tile, TutorQuestion } from '@/lib/learn/tutor/types';
import type { Lesson, Skill } from '@/lib/learn/types';
import { ExplainInput, SequenceBuilder } from './answer-input';
import { type ReviewResponse, type StartResponse, tutorApi } from './api';
import { FeedbackCard } from './feedback-card';
import { FieldManual } from './field-manual';
import { RemedyPanel } from './remedy-panel';
import { type ChatMessage, ChatLog, HeartBurst, type Mood, useNickname, ValkoHeader, withName } from './valko-chat';

type Phase = 'loading' | 'answer' | 'reviewing' | 'feedback' | 'stretch' | 'manual' | 'error';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function TileRow({ ids, task, states }: { ids: string[]; task: SequenceTask; states?: Record<string, 'right' | 'moved' | 'wrong'> }) {
  const byId = new Map(task.palette.map((t) => [t.id, t] as [string, Tile]));
  return (
    <span className="flex flex-wrap gap-1.5">
      {ids.map((id, i) => {
        const t = byId.get(id);
        const s = states?.[id];
        return (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: order matters, ids can repeat
            key={`${id}-${i}`}
            className={`inline-flex items-center gap-1 rounded-xl px-2 py-1 text-xs font-bold ${s === 'right' ? 'bg-emerald-200 text-emerald-900' : s === 'moved' ? 'bg-amber-200 text-amber-900' : s === 'wrong' ? 'bg-rose-200 text-rose-900' : 'bg-white/70 text-[#062b44]'}`}
          >
            <span className="text-base">{t?.emoji}</span>
            {s && t?.reveal ? t.reveal : task.palette.length > 12 ? '' : (t?.label.split(',')[0] ?? id).slice(0, 26)}
          </span>
        );
      })}
    </span>
  );
}

export function TeachStep({
  lesson,
  title,
  skill,
  onMastered,
  onContinue,
}: {
  lesson: Lesson;
  title: string;
  skill?: Skill;
  onMastered: () => void;
  onContinue: () => void;
}) {
  const material = useMemo(() => materialFromLesson(lesson, title, skill), [lesson, title, skill]);
  const { data } = useLearner();
  const name = useNickname(data?.progress.displayName);
  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState('');
  const [start, setStart] = useState<StartResponse | null>(null);
  const [question, setQuestion] = useState<TutorQuestion | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [typing, setTyping] = useState(false);
  const [mood, setMood] = useState<Mood>('idle');
  const [jump, setJump] = useState(0);
  const [result, setResult] = useState<ReviewResponse | null>(null);
  const [manual, setManual] = useState<{ items: NonNullable<ReviewResponse['fieldManual']>; illustration?: string | null } | null>(null);
  const [stretchAsk, setStretchAsk] = useState<string | null>(null);
  const [burst, setBurst] = useState(false);
  const [attemptsLeft, setAttemptsLeft] = useState(6);
  const [capped, setCapped] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const nameRef = useRef(name);
  nameRef.current = name;

  const say = useCallback(async (content: React.ReactNode, delay = 650) => {
    setTyping(true);
    await wait(delay);
    setTyping(false);
    setMessages((m) => [...m, { id: `v${Date.now()}${Math.random()}`, from: 'valko', content }]);
  }, []);

  const ask = useCallback(
    async (q: TutorQuestion, intro?: string) => {
      setQuestion(q);
      if (intro) await say(intro, 500);
      await say(<span>{withName(q.ask, nameRef.current)}</span>, 900);
      if (q.hint) setMessages((m) => [...m, { id: `h${Date.now()}`, from: 'valko', content: <span className="text-xs font-semibold text-pink-400">💡 {q.hint}</span> }]);
      setMood('idle');
      setPhase('answer');
    },
    [say],
  );

  useEffect(() => {
    let cancelled = false;
    tutorApi
      .start(material)
      .then(async (s) => {
        if (cancelled) return;
        setStart(s);
        setAttemptsLeft(s.attemptsLeft);
        if (s.state.mastered) {
          onMastered();
          setMood('love');
          await say(<span>{withName('{name}!! You already taught me this one 💖 Here’s our field manual again.', nameRef.current)}</span>);
          if (s.fieldManual) setManual({ items: s.fieldManual, illustration: s.illustration });
          setPhase('manual');
          return;
        }
        const resume = s.state.attempts > 0 ? `Welcome back! Last time you got me to ${s.state.lastMastery}% 🐾 Let’s finish!` : undefined;
        await ask(s.question, resume);
        if (s.resting) setMessages((m) => [...m, { id: 'rest', from: 'valko', content: <span className="text-xs font-semibold text-indigo-400">😴 Valko is resting, using quick check</span> }]);
      })
      .catch((e: Error) => {
        if (cancelled) return;
        setError(e.message);
        setPhase('error');
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [material]);

  useEffect(() => {
    if (messages.length > 1) bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, phase]);

  const submit = async (answer: { answer?: string; sequence?: string[] }) => {
    if (!question) return;
    const q = question;
    setMessages((m) => [
      ...m,
      {
        id: `me${Date.now()}`,
        from: 'me',
        content: answer.sequence && q.sequence ? <TileRow ids={answer.sequence} task={q.sequence} /> : answer.answer,
      },
    ]);
    setPhase('reviewing');
    setMood('thinking');
    setResult(null);
    setTyping(true);
    try {
      const r = await tutorApi.review(material, q.id, answer);
      setTyping(false);
      if (q.id === 'stretch') {
        setMood('love');
        await say(r.review.headline, 300);
        if (r.fieldManual) setManual({ items: r.fieldManual, illustration: r.illustration });
        setPhase('manual');
        return;
      }
      setResult(r);
      setAttemptsLeft(Math.max(0, attemptsLeft - 1));
      setCapped(r.capped);
      if (answer.sequence && q.sequence) {
        const states: Record<string, 'right' | 'moved' | 'wrong'> = {};
        for (const id of answer.sequence) {
          const c = r.review.concepts.find((x) => x.id === id);
          states[id] = c?.status === 'covered' ? 'right' : c?.status === 'partial' ? 'moved' : 'wrong';
        }
        setMessages((m) => [...m, { id: `rv${Date.now()}`, from: 'valko', content: <TileRow ids={answer.sequence ?? []} task={q.sequence as SequenceTask} states={states} /> }]);
      }
      await say(r.review.headline, 200);
      if (r.review.mastered) {
        setMood('happy');
        setJump((j) => j + 1);
        setBurst(true);
        emitOcean('correct');
        if (r.snapshot) setLearner(r.snapshot as Parameters<typeof setLearner>[0]);
        if (r.reward) emitReward(r.reward);
        onMastered();
        if (r.reward?.coins) await say(`+${r.reward.coins} coins and the “Taught Valko” medal 🎓 for you!`, 500);
        if (r.fieldManual) setManual({ items: r.fieldManual, illustration: r.illustration });
        if (r.stretch) {
          setStretchAsk(r.stretch);
          await say(<span>{withName(r.stretch, nameRef.current)}</span>, 1100);
          setQuestion({ id: 'stretch', mode: 'explain', ask: r.stretch, focus: [] });
          setPhase('stretch');
        } else setPhase('manual');
      } else {
        setMood('confused');
        emitOcean('wrong');
        if (!r.capped) await say('Let’s fix the gap together! Pick what helps you most below 👇', 500);
        else await say('I’m getting sleepy 😴 I saved the tricky bits as flashcards. Let’s finish tomorrow!', 500);
        setPhase('feedback');
      }
    } catch (e) {
      setTyping(false);
      setMood('confused');
      await say(`Oops — ${(e as Error).message}`, 200);
      setPhase('answer');
    }
  };

  const askAgain = (plan: RemedyPlan) => {
    setResult(null);
    void ask(plan.followUp, 'Okay! New question, same idea 🐾');
  };

  const mode = question?.mode ?? start?.mode ?? 'explain';

  return (
    <div className="flex flex-col gap-4">
      <div className="tv-chat flex flex-col gap-4 p-4 sm:p-5">
        <HeartBurst show={burst} />
        <ValkoHeader
          mood={mood}
          jump={jump}
          subtitle={
            <span>
              Teach me and I’ll remember! Mastery goal: 90% ·{' '}
              {mode === 'emoji' ? 'sign it with emoji tiles' : mode === 'steps' ? 'put the steps in order' : 'explain in your own words'}
            </span>
          }
        />
        {phase === 'loading' && messages.length === 0 && <ChatLog messages={[]} typing />}
        <ChatLog messages={messages} typing={typing} />
        {phase === 'error' && (
          <div className="relative z-[1] flex flex-col items-start gap-2">
            <p className="text-sm text-pink-50">Valko couldn’t find the question ({error}).</p>
            <PrimaryButton onClick={() => window.location.reload()}>Try again</PrimaryButton>
          </div>
        )}
        {(phase === 'answer' || phase === 'reviewing') && question && (
          question.sequence && question.mode !== 'explain' ? (
            <SequenceBuilder key={question.id} task={question.sequence} mode={question.mode === 'emoji' ? 'emoji' : 'steps'} onSubmit={(ids) => submit({ sequence: ids })} disabled={phase === 'reviewing'} />
          ) : (
            <ExplainInput key={question.id} onSubmit={(t) => submit({ answer: t })} disabled={phase === 'reviewing'} />
          )
        )}
        {phase === 'stretch' && stretchAsk && (
          <div className="relative z-[1] flex flex-col gap-2">
            <ExplainInput onSubmit={(t) => submit({ answer: t })} placeholder="What could go wrong, and how do you avoid it?" cta="Tell Valko 🐾" />
            <button type="button" className="self-start text-xs font-semibold text-pink-100/80 underline" onClick={() => setPhase('manual')}>
              Skip → show me the field manual
            </button>
          </div>
        )}
        <div ref={bottom} />
      </div>

      {phase === 'feedback' && result && (
        <>
          <FeedbackCard review={result.review} core={result.core} attemptsLeft={attemptsLeft} />
          {!capped && <RemedyPanel plans={result.plans} slug={lesson.skillSlug} onAskAgain={askAgain} />}
          {!capped && result.plans.length === 0 && (
            <PrimaryButton onClick={() => start && ask(start.question, 'Let’s try that once more!')}>Ask me again 🐾</PrimaryButton>
          )}
        </>
      )}

      {phase === 'manual' && manual && <FieldManual items={manual.items} illustration={manual.illustration} title={title} />}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        {phase !== 'manual' && phase !== 'stretch' ? (
          <Link
            href="/deep-dive"
            onClick={() => {
              try {
                window.localStorage.setItem('cursito:teach-later', JSON.stringify({ slug: lesson.skillSlug, title }));
              } catch {}
            }}
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/25 bg-white/10 px-5 py-2 text-sm font-medium text-white hover:bg-white/20"
          >
            💤 Continue later (progress saved)
          </Link>
        ) : (
          <Link href="/review" className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/25 bg-white/10 px-5 py-2 text-sm font-medium text-white hover:bg-white/20">
            🗂️ My flashcards
          </Link>
        )}
        {(phase === 'manual' || phase === 'stretch') && <PrimaryButton onClick={onContinue}>Listen to the recap →</PrimaryButton>}
        {phase === 'feedback' && capped && <GhostButton onClick={onContinue} disabled>Done unlocks at 90% mastery 🔒</GhostButton>}
      </div>
    </div>
  );
}
