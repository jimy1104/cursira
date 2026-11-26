import type { Question } from '@/lib/learn/types';

export type QuestionOf<K extends Question['kind']> = Extract<
  Question,
  { kind: K }
>;

export interface GameProps<K extends Question['kind']> {
  question: QuestionOf<K>;
  /** Called exactly once when the player commits an answer. */
  onAnswer: (correct: boolean) => void;
  /** Compact layout, e.g. inside the video overlay. */
  compact?: boolean;
}
