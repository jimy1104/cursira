'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { type ReactNode, useMemo, useState } from 'react';
import { cx, GlassCard, PrimaryButton } from '@/components/learn/lesson/glass';
import { buildPool, planMix, seededRng } from '@/lib/learn/games/adapters';
import { pickSimulator } from '@/lib/learn/games/simulators';
import type { Lesson, PracticeGameId, PracticeMode, Question } from '@/lib/learn/types';
import { GAME_BY_ID, GAMES, type GameMeta } from './registry';
import { SimLab } from './sim-lab';
import type { Summary } from './stage';
import { CprArt, MixArt, PhetArt, QuickArt, RandomArt } from './thumbs';

type Run =
  | { kind: 'pick' }
  | { kind: 'quick' }
  | { kind: 'sim'; seed: number }
  | {
      kind: 'games';
      label: string;
      queue: { game: PracticeGameId; questions: Question[] }[];
      pos: number;
      seed: number;
      interstitial: boolean;
    }
  | { kind: 'after'; summaries: Summary[] };

/**
 * Practice step v2: "Choose your game". Every game plays the lesson's real
 * questions through the adapters in lib/learn/games/adapters.ts, and reports
 * each question once via onAnswer so progress and coins keep working.
 */
export function ArcadePractice({
  lesson,
  results,
  distractors,
  onAnswer,
  onContinue,
  renderQuick,
  continueLabel = 'Listen to the recap →',
}: {
  continueLabel?: string;
  lesson: Lesson;
  results: Record<string, boolean>;
  distractors: string[];
  onAnswer: (q: Question, correct: boolean) => void;
  onContinue: () => void;
  /** The classic one-question-at-a-time games ("Quick" mode). */
  renderQuick: (back: () => void) => ReactNode;
}) {
  const questions = lesson.practice;
  const pool = useMemo(() => buildPool([...lesson.practice, ...lesson.checkpoints], distractors), [lesson, distractors]);
  const sim = useMemo(() => pickSimulator(lesson), [lesson]);
  const [run, setRun] = useState<Run>({ kind: 'pick' });
  const [collected, setCollected] = useState<Summary[]>([]);

  const start = (mode: PracticeMode) => {
    const seed = Math.floor(Math.random() * 1e9);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (mode.kind === 'quick') return setRun({ kind: 'quick' });
    if (mode.kind === 'simulator') return setRun({ kind: 'sim', seed });
    if (mode.kind === 'mix') {
      const queue = planMix(questions, GAMES.map((g) => g.id), seededRng(seed), 2);
      return setRun({ kind: 'games', label: 'Mix it up', queue, pos: 0, seed, interstitial: true });
    }
    const id = mode.kind === 'game' ? mode.game : GAMES[Math.floor(Math.random() * GAMES.length)].id;
    setRun({
      kind: 'games',
      label: mode.kind === 'random' ? 'Random game' : GAME_BY_ID[id].title,
      queue: [{ game: id, questions }],
      pos: 0,
      seed,
      interstitial: mode.kind === 'random',
    });
  };

  const done = (s: Summary) => {
    const all = [...collected, s];
    setCollected(all);
    if (run.kind === 'games' && run.pos + 1 < run.queue.length) {
      setRun({ ...run, pos: run.pos + 1, interstitial: true });
      return;
    }
    setRun({ kind: 'after', summaries: all });
    setCollected([]);
  };

  const answeredAll = questions.every((q) => q.id in results);

  return (
    <div className="flex flex-col gap-4">
      {run.kind !== 'quick' && <Pips questions={questions} results={results} />}
      <AnimatePresence mode="wait">
        <motion.div
          key={run.kind === 'games' ? `${run.kind}-${run.seed}-${run.pos}-${run.interstitial}` : run.kind}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.2 }}
        >
          {run.kind === 'pick' && (
            <Picker
              sim={sim}
              onStart={start}
              answeredAll={answeredAll}
              onContinue={onContinue}
              continueLabel={continueLabel}
              empty={questions.length === 0}
            />
          )}
          {run.kind === 'quick' && renderQuick(() => setRun({ kind: 'pick' }))}
          {run.kind === 'sim' && sim && (
            <SimLab
              spec={sim}
              questions={questions}
              pool={pool}
              keyPoints={lesson.keyPoints}
              seed={run.seed}
              onAnswer={onAnswer}
              onDone={done}
            />
          )}
          {run.kind === 'games' &&
            (run.interstitial ? (
              <NextUp
                meta={GAME_BY_ID[run.queue[run.pos].game]}
                step={run.pos + 1}
                of={run.queue.length}
                count={run.queue[run.pos].questions.length}
                onGo={() => setRun({ ...run, interstitial: false })}
                onBack={() => setRun({ kind: 'pick' })}
              />
            ) : (
              <GameHost
                key={`${run.seed}-${run.pos}`}
                meta={GAME_BY_ID[run.queue[run.pos].game]}
                questions={run.queue[run.pos].questions}
                pool={pool}
                keyPoints={lesson.keyPoints}
                seed={run.seed + run.pos}
                onAnswer={onAnswer}
                onDone={done}
                onBack={() => setRun({ kind: 'pick' })}
              />
            ))}
          {run.kind === 'after' && (
            <After
              summaries={run.summaries}
              questions={questions}
              results={results}
              onAgain={() => setRun({ kind: 'pick' })}
              onContinue={onContinue}
              continueLabel={continueLabel}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function Pips({ questions, results }: { questions: Question[]; results: Record<string, boolean> }) {
  if (!questions.length) return null;
  return (
    <div className="flex gap-1.5 px-1" aria-label="Practice progress">
      {questions.map((g) => (
        <span
          key={g.id}
          className={cx(
            'h-2 flex-1 rounded-full transition-colors duration-500',
            g.id in results ? (results[g.id] ? 'bg-emerald-300' : 'bg-amber-200') : 'bg-white/20',
          )}
        />
      ))}
    </div>
  );
}

function GameHost({
  meta,
  onBack,
  ...props
}: {
  meta: GameMeta;
  onBack: () => void;
  questions: Question[];
  pool: string[];
  keyPoints: string[];
  seed: number;
  onAnswer: (q: Question, correct: boolean) => void;
  onDone: (s: Summary) => void;
}) {
  const { Component } = meta;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between px-1">
        <button type="button" onClick={onBack} className="rounded-full bg-slate-900/40 px-3 py-1.5 text-xs font-semibold text-white/90 ring-1 ring-white/15 backdrop-blur hover:bg-white/15">
          ← All games
        </button>
        <span className="text-xs font-semibold uppercase tracking-widest text-cyan-100/90">
          {meta.family} · {props.questions.length} question{props.questions.length === 1 ? '' : 's'}
        </span>
      </div>
      <div className="-mx-2 sm:mx-0">
        <Component {...props} />
      </div>
    </div>
  );
}

function Picker({
  sim,
  onStart,
  answeredAll,
  onContinue,
  empty,
  continueLabel,
}: {
  continueLabel: string;
  sim: ReturnType<typeof pickSimulator>;
  onStart: (m: PracticeMode) => void;
  answeredAll: boolean;
  onContinue: () => void;
  empty: boolean;
}) {
  if (empty) {
    return (
      <GlassCard className="text-center">
        <p className="mb-4">No practice games for this lesson — onwards!</p>
        <PrimaryButton onClick={onContinue}>Continue →</PrimaryButton>
      </GlassCard>
    );
  }
  const arcade = GAMES.filter((g) => g.family === 'Arcade');
  const party = GAMES.filter((g) => g.family === 'Party');
  return (
    <GlassCard className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-cyan-200">Practice</p>
          <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Choose your game</h2>
          <p className="text-sm text-white/70">Every game uses this lesson’s questions. Pick one, or let the ocean decide.</p>
        </div>
        {answeredAll && (
          <PrimaryButton onClick={onContinue} className="text-sm">
            Done — {continueLabel}
          </PrimaryButton>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <BigOption title="Random game" sub="Surprise me" art={<RandomArt />} tone="from-cyan-300/50 to-sky-600/30" onClick={() => onStart({ kind: 'random' })} />
        <BigOption title="Mix it up" sub="A new game every 2 questions" art={<MixArt />} tone="from-fuchsia-400/40 to-indigo-600/30" onClick={() => onStart({ kind: 'mix' })} />
        {sim && (
          <BigOption
            title={sim.kind === 'cpr' ? 'CPR Simulator' : 'Science Lab'}
            sub={sim.kind === 'cpr' ? 'Pulse Rescue: real rhythm & depth' : `PhET: ${sim.title}`}
            art={sim.kind === 'cpr' ? <CprArt /> : <PhetArt />}
            tone="from-rose-400/40 to-amber-500/30"
            badge="Hands-on"
            onClick={() => onStart({ kind: 'simulator' })}
          />
        )}
        <BigOption title="Quick mode" sub="Classic bubbles & tiles" art={<QuickArt />} tone="from-slate-300/20 to-slate-600/20" onClick={() => onStart({ kind: 'quick' })} />
      </div>
      <Section title="Arcade" emoji="🕹️" games={arcade} onStart={onStart} />
      <Section title="Party games" emoji="🎉" games={party} onStart={onStart} />
    </GlassCard>
  );
}

function Section({
  title,
  emoji,
  games,
  onStart,
}: {
  title: string;
  emoji: string;
  games: GameMeta[];
  onStart: (m: PracticeMode) => void;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-bold uppercase tracking-widest text-white/80">
        <span aria-hidden>{emoji}</span> {title}
      </h3>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {games.map((g, i) => (
          <motion.button
            type="button"
            key={g.id}
            onClick={() => onStart({ kind: 'game', game: g.id })}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.04 }}
            whileHover={{ y: -4, rotate: i % 2 ? 1 : -1 }}
            whileTap={{ scale: 0.95 }}
            className={cx(
              'group flex flex-col overflow-hidden rounded-2xl border border-white/20 bg-gradient-to-br text-left shadow-lg transition-shadow hover:shadow-cyan-400/30',
              g.tone,
            )}
          >
            <div className="relative h-24 bg-slate-950/30 p-2 transition-transform group-hover:scale-105">{g.art}</div>
            <div className="flex flex-1 flex-col gap-0.5 p-2.5">
              <span className="font-extrabold leading-tight">{g.title}</span>
              <span className="text-[11px] leading-snug text-white/75">{g.blurb}</span>
            </div>
          </motion.button>
        ))}
      </div>
    </section>
  );
}

function BigOption({
  title,
  sub,
  art,
  tone,
  badge,
  onClick,
}: {
  title: string;
  sub: string;
  art: ReactNode;
  tone: string;
  badge?: string;
  onClick: () => void;
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.95 }}
      className={cx(
        'relative flex flex-col items-start gap-1 rounded-2xl border border-white/25 bg-gradient-to-br p-2.5 text-left shadow-lg sm:flex-row sm:items-center sm:gap-2 sm:p-2',
        tone,
      )}
    >
      {badge && (
        <span className="absolute -top-2 right-2 rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-black uppercase text-slate-900">{badge}</span>
      )}
      <span className="h-10 w-14 shrink-0 sm:h-12 sm:w-16">{art}</span>
      <span className="min-w-0">
        <span className="block font-extrabold leading-tight">{title}</span>
        <span className="block text-[11px] leading-snug text-white/75">{sub}</span>
      </span>
    </motion.button>
  );
}

function NextUp({
  meta,
  step,
  of,
  count,
  onGo,
  onBack,
}: {
  meta: GameMeta;
  step: number;
  of: number;
  count: number;
  onGo: () => void;
  onBack: () => void;
}) {
  return (
    <GlassCard className="flex flex-col items-center gap-3 py-8 text-center">
      <p className="text-xs font-bold uppercase tracking-widest text-cyan-200">
        {of > 1 ? `Game ${step} of ${of}` : 'Your random game is…'}
      </p>
      <motion.div
        initial={{ scale: 0.3, rotate: -20 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 200, damping: 12 }}
        className={cx('h-28 w-40 rounded-2xl border border-white/20 bg-gradient-to-br p-2', meta.tone)}
      >
        {meta.art}
      </motion.div>
      <h3 className="text-3xl font-extrabold">{meta.title}</h3>
      <p className="max-w-sm text-sm text-white/75">{meta.blurb}</p>
      <p className="text-xs text-white/60">
        {count} question{count === 1 ? '' : 's'} inside
      </p>
      <div className="flex gap-2">
        <button type="button" onClick={onBack} className="rounded-full border border-white/25 px-4 py-2 text-sm font-semibold text-white/85 hover:bg-white/10">
          Pick myself
        </button>
        <PrimaryButton onClick={onGo}>Let’s go! →</PrimaryButton>
      </div>
    </GlassCard>
  );
}

function After({
  summaries,
  questions,
  results,
  onAgain,
  onContinue,
  continueLabel,
}: {
  continueLabel: string;
  summaries: Summary[];
  questions: Question[];
  results: Record<string, boolean>;
  onAgain: () => void;
  onContinue: () => void;
}) {
  const score = summaries.reduce((a, s) => a + s.score, 0);
  const right = questions.filter((q) => results[q.id]).length;
  return (
    <GlassCard className="flex flex-col items-center gap-3 py-8 text-center">
      <p className="text-5xl" aria-hidden>
        🏆
      </p>
      <h3 className="text-2xl font-extrabold">Practice complete!</h3>
      <div className="flex flex-wrap justify-center gap-2 text-sm">
        <span className="rounded-full bg-white/15 px-3 py-1 font-semibold">
          🎯 {right}/{questions.length} questions right
        </span>
        <span className="rounded-full bg-amber-300/90 px-3 py-1 font-bold text-slate-900">{score.toLocaleString()} pts</span>
      </div>
      <p className="max-w-sm text-xs text-white/65">
        Your first answer to each question is what counts for progress. Replays are just for fun (and mastery).
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={onAgain} className="min-h-11 rounded-full border border-white/25 px-5 text-sm font-semibold hover:bg-white/10">
          🎮 Play another game
        </button>
        <PrimaryButton onClick={onContinue}>{continueLabel}</PrimaryButton>
      </div>
    </GlassCard>
  );
}
