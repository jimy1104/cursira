// Lesson → TutorMaterial (client-safe; the server does the same from its cache).

import type { Lesson, Skill } from '../types';
import type { TutorMaterial } from './types';

export function materialFromLesson(lesson: Lesson, skillTitle: string, skill?: Skill): TutorMaterial {
  const checkpoints: TutorMaterial['checkpoints'] = [];
  let steps: string[] | undefined;
  for (const q of [...lesson.checkpoints, ...lesson.practice]) {
    if (q.kind === 'multiple-choice') {
      checkpoints.push({
        prompt: q.prompt,
        answer: q.options[q.answerIndex] ?? '',
        explanation: q.explanation,
        atSec: q.atSec,
        wrong: q.options.filter((_, i) => i !== q.answerIndex),
      });
    } else if (q.kind === 'fill-blank') {
      checkpoints.push({ prompt: q.sentence, answer: q.answer, explanation: q.explanation, atSec: q.atSec });
    } else if (q.kind === 'order-steps' && !steps) {
      steps = q.steps;
    }
  }
  return {
    skillSlug: lesson.skillSlug,
    skillTitle: skill?.title ?? skillTitle,
    category: skill?.category,
    kind: skill?.topic?.kind ?? (skill?.project ? 'build' : 'knowledge'),
    video: {
      youtubeId: lesson.video.youtubeId,
      title: lesson.video.title,
      durationSec: lesson.video.durationSec,
      channel: lesson.video.channel,
    },
    keyPoints: lesson.keyPoints.slice(0, 10),
    checkpoints: checkpoints.slice(0, 16),
    ...(steps ? { steps: steps.slice(0, 8) } : {}),
    sources: (lesson.sources ?? []).slice(0, 6).map((s) => ({
      id: s.id,
      title: s.title,
      url: s.url,
      abstract: s.abstract?.slice(0, 800),
    })),
  };
}
