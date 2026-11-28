import type { StudyMethod } from './types';

export const METHOD_INFO: Record<StudyMethod, { label: string; emoji: string; blurb: string }> = {
  'active-recall': { label: 'Active recall', emoji: '🧠', blurb: 'Pull it out of your head before you look' },
  'spaced-repetition': { label: 'Spaced repetition', emoji: '🗓️', blurb: 'Leitner box: review in 1, 7, 15 and 30 days' },
  feynman: { label: 'Feynman', emoji: '🗣️', blurb: 'Explain it simply, find the gap, fix it' },
  'deliberate-practice': { label: 'Deliberate practice', emoji: '🎯', blurb: 'Repeat the exact move, slowly, with feedback' },
  pomodoro: { label: 'Pomodoro', emoji: '🍅', blurb: '25 min focus, 5 min break' },
  'applied-project': { label: 'Applied project', emoji: '🛠️', blurb: 'Use it on something real' },
  sq4r: { label: 'SQ4R', emoji: '📖', blurb: 'Survey, Question, Read, Reflect, Recite, Review' },
  chunking: { label: 'Chunking', emoji: '🧩', blurb: 'Split it into tiny pieces' },
};
