'use client';

import { useCallback, useMemo, useRef } from 'react';
import { type Rng, seededRng, Tally } from '@/lib/learn/games/adapters';
import { emitOcean } from '@/lib/learn/ocean-events';
import type { Question } from '@/lib/learn/types';
import type { Summary } from './stage';

/** Props every arcade game receives. */
export interface PlayProps {
  questions: Question[];
  /** Distractor pool built from the whole lesson. */
  pool: string[];
  keyPoints: string[];
  seed: number;
  /** Called once per underlying lesson question. */
  onAnswer: (q: Question, correct: boolean) => void;
  onDone: (s: Summary) => void;
}

export type RoundRef = { qid: string; id: string };

/**
 * Build rounds once per seed and get a `report(round, ok)` that forwards a
 * verdict to the lesson exactly once per question.
 */
export function useRounds<R extends RoundRef>(
  props: Pick<PlayProps, 'questions' | 'pool' | 'seed' | 'onAnswer'>,
  build: (q: Question, pool: string[], rng: Rng) => R[],
) {
  const { questions, pool, seed } = props;
  const rounds = useMemo(() => {
    const rng = seededRng(seed);
    return questions.flatMap((q) => build(q, pool, rng));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questions, pool, seed]);
  const onAnswerRef = useRef(props.onAnswer);
  onAnswerRef.current = props.onAnswer;
  const tallyRef = useRef<Tally | null>(null);
  const correctRef = useRef(0);
  const reset = useCallback(() => {
    tallyRef.current = new Tally(rounds);
    correctRef.current = 0;
  }, [rounds]);
  if (!tallyRef.current) tallyRef.current = new Tally(rounds);

  const report = useCallback(
    (round: RoundRef, ok: boolean) => {
      const tally = tallyRef.current;
      if (!tally) return;
      const verdict = tally.record(round, ok);
      if (verdict) {
        const q = questions.find((x) => x.id === verdict.qid);
        if (verdict.correct) correctRef.current++;
        // The lesson's onAnswer emits the ocean event (and the top bar turns
        // 'correct' into coins), so we never emit 'correct' ourselves.
        if (q) onAnswerRef.current(q, verdict.correct);
      } else if (!ok) {
        // Partial-round miss: waves only ('wrong' is never rewarded).
        emitOcean('wrong');
      }
    },
    [questions],
  );

  /** Report any unreached question as wrong and return the final counts. */
  const settle = useCallback(() => {
    const tally = tallyRef.current;
    if (tally) {
      for (const v of tally.flush()) {
        const q = questions.find((x) => x.id === v.qid);
        if (v.correct) correctRef.current++;
        if (q) onAnswerRef.current(q, v.correct);
      }
    }
    return { correct: correctRef.current, total: questions.length };
  }, [questions]);

  return { rounds, report, settle, reset };
}
