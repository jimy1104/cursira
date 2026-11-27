// Gemini rubric review for the "Your turn" step (falls back to the checklist).

import { generateObject } from 'ai';
import { z } from 'zod';
import { getLearnModel } from '../curation/llm';
import type { Skill } from '../types';
import { CRITERIA, cleanLinks, deterministicReview, type ProjectReview, type ProjectSubmission } from './review';

const schema = z.object({
  criteria: z
    .array(
      z.object({
        id: z.enum(['clarity', 'scope', 'references', 'design', 'technical']),
        level: z.number().int().min(0).max(3).describe('0 missing, 1 needs work, 2 good, 3 strong'),
        note: z.string().describe('One short, encouraging sentence'),
      }),
    )
    .length(5),
  improvements: z.array(z.string()).min(2).max(6).describe('Concrete, specific changes, each one sentence'),
  improvedPrompt: z.string().describe('The learner’s prompt rewritten to be excellent, keeping their idea'),
  summary: z.string(),
});

export async function reviewProject(
  sub: ProjectSubmission,
  skill?: Pick<Skill, 'title' | 'category' | 'project'>,
  grounding: string[] = [],
): Promise<ProjectReview> {
  const fallback = deterministicReview(sub, skill);
  const model = await getLearnModel();
  if (!model) return fallback;
  const { valid } = cleanLinks(sub.links);
  try {
    const { object } = await generateObject({
      model,
      schema,
      temperature: 0.2,
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(45_000),
      system:
        `You coach learners aged 15–25 who are planning a small project after a short video lesson. Review their plan against the rubric, be specific and encouraging (never harsh), and keep the first version small enough to finish in a weekend. Rubric: ${CRITERIA.map((c) => `${c.id} = ${c.what}`).join('; ')}.`,
      prompt:
        `Skill: ${skill?.title ?? sub.skillSlug}\nProject goal: ${skill?.project?.goal ?? 'Plan a small project'}\nIdea: ${sub.idea}\nReference links: ${valid.join(', ') || '(none)'}\nTheir prompt for the AI:\n${sub.prompt}\n\n${grounding.length ? `What the lesson taught (use it in your advice):\n- ${grounding.slice(0, 8).join('\n- ')}` : ''}`,
    });
    const label = new Map(CRITERIA.map((c) => [c.id, c.label]));
    return {
      criteria: CRITERIA.map((c) => {
        const r = object.criteria.find((x) => x.id === c.id);
        return { id: c.id, label: label.get(c.id) ?? c.id, level: (r?.level ?? 1) as 0 | 1 | 2 | 3, note: r?.note ?? '' };
      }),
      improvements: object.improvements,
      improvedPrompt: object.improvedPrompt,
      summary: object.summary,
      generator: 'llm',
    };
  } catch (err) {
    console.warn('[cursito] project review failed, using checklist:', (err as Error).message);
    return fallback;
  }
}
