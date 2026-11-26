'use client';

import type { Question } from '@/lib/learn/types';
import { BubbleChoice } from './bubble-choice';
import { MemoryMatch } from './memory-match';
import { OrderSteps } from './order-steps';
import { RiddleGame } from './riddle-game';
import { WordTiles } from './word-tiles';

/** Renders the playful game that matches a question's kind. */
export function QuestionGame({
  question,
  onAnswer,
  compact,
  distractors,
}: {
  question: Question;
  onAnswer: (correct: boolean) => void;
  compact?: boolean;
  distractors?: string[];
}) {
  switch (question.kind) {
    case 'multiple-choice':
      return (
        <BubbleChoice
          question={question}
          onAnswer={onAnswer}
          compact={compact}
        />
      );
    case 'fill-blank':
      return (
        <WordTiles
          question={question}
          onAnswer={onAnswer}
          compact={compact}
          distractors={distractors}
        />
      );
    case 'match-pairs':
      return <MemoryMatch question={question} onAnswer={onAnswer} />;
    case 'riddle':
      return <RiddleGame question={question} onAnswer={onAnswer} />;
    case 'order-steps':
      return <OrderSteps question={question} onAnswer={onAnswer} />;
    default:
      return null;
  }
}

export const GAME_LABEL: Record<Question['kind'], string> = {
  'multiple-choice': 'Bubble pop',
  'fill-blank': 'Word tiles',
  'match-pairs': 'Memory match',
  riddle: 'Riddle',
  'order-steps': 'Sort it out',
};
