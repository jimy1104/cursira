import { z } from 'zod';

const slug = z.string().min(1).max(120).regex(/^[a-z0-9][a-z0-9-]*$/);
const str = (max: number) => z.string().max(max);

export const materialSchema = z.object({
  skillSlug: slug,
  skillTitle: str(120).min(1),
  category: z.enum(['first-aid', 'programming', 'ai', 'sign-language', 'drawing', 'productivity', 'other']).optional(),
  kind: z.enum(['build', 'knowledge']).optional(),
  video: z.object({
    youtubeId: z.string().min(1).max(40).regex(/^[\w-]+$/),
    title: str(300),
    durationSec: z.number().min(0).max(36_000),
    channel: str(200).optional(),
  }),
  keyPoints: z.array(str(400)).min(1).max(12),
  checkpoints: z
    .array(
      z.object({
        prompt: str(400),
        answer: str(300),
        explanation: str(600).optional(),
        atSec: z.number().min(0).max(36_000).optional(),
        wrong: z.array(str(300)).max(6).optional(),
      }),
    )
    .max(20),
  steps: z.array(str(300)).max(10).optional(),
  sources: z
    .array(z.object({ id: str(200), title: str(400), url: str(1000), abstract: str(1200).optional() }))
    .max(8),
});

export const questionBody = z.object({
  material: materialSchema,
  questionId: z.string().max(80).optional(),
});

export const reviewBody = z.object({
  material: materialSchema,
  questionId: z.string().min(1).max(80),
  answer: z.string().max(4000).optional(),
  sequence: z.array(z.string().max(60)).max(20).optional(),
});

export const deckBody = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('add'),
    cards: z.array(z.object({ skillSlug: slug, front: str(300).min(2), back: str(600).min(1) })).min(1).max(10),
  }),
  z.object({ action: z.literal('review'), cardId: z.string().min(1).max(80), correct: z.boolean() }),
  z.object({ action: z.literal('remove'), cardId: z.string().min(1).max(80) }),
]);
