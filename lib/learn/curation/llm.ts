// Optional LLM helpers. Everything degrades gracefully when no model is configured.

import { generateObject, type LanguageModel } from 'ai';
import { z } from 'zod';
import type { JudgeVerdict } from '../types';
import { getCurationConfig } from './config';
import { verdictScore } from './funnel';
import { quotaBlockedUntil, quotaFetch } from './quota';

export const DEFAULT_MODEL = 'gemini-3.8-flash';

/** Why AI is (not) available right now: the tutor shows "Valko is resting" when blocked. */
export function llmStatus(): 'ok' | 'off' | 'blocked' {
  if (process.env.DEEPDIVE_LLM === 'off' || !process.env.GOOGLE_GENERATIVE_AI_API_KEY) return 'off';
  return quotaBlockedUntil('gemini') ? 'blocked' : 'ok';
}

function llmEnabled(): boolean {
  return (
    process.env.DEEPDIVE_LLM !== 'off' &&
    !!process.env.GOOGLE_GENERATIVE_AI_API_KEY &&
    !quotaBlockedUntil('gemini')
  );
}

/**
 * Returns the configured model, or null when no key is set (lessons then use
 * the free deterministic generator).
 * Google Gemini via GOOGLE_GENERATIVE_AI_API_KEY (free tier in Google AI Studio).
 * DEEPDIVE_MODEL picks the Gemini model; DEEPDIVE_LLM=off disables AI.
 */
export async function getLearnModel(modelId?: string): Promise<LanguageModel | null> {
  if (!llmEnabled()) return null;
  try {
    const { createGoogleGenerativeAI } = await import('@ai-sdk/google');
    const provider = createGoogleGenerativeAI({ fetch: quotaFetch('gemini') });
    return provider(modelId || process.env.DEEPDIVE_MODEL || DEFAULT_MODEL);
  } catch (err) {
    console.warn('[cursito] Gemini unavailable:', err);
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Video input (Gemini watches a public YouTube URL)                   */
/* ------------------------------------------------------------------ */

export const YOUTUBE_URL_PATTERNS = [
  /^https:\/\/(www\.|m\.)?youtube\.com\/watch\?v=[\w-]{6,}/,
  /^https:\/\/youtu\.be\/[\w-]{6,}/,
];

/**
 * `@ai-sdk/google@2.0.0-beta.4` passes a URL file part straight through as
 * `fileData.fileUri` (which is how the Gemini API accepts public YouTube
 * videos), but its `supportedUrls` only lists the Files API, so the AI SDK
 * would otherwise try to *download* the YouTube page and inline it. This
 * wrapper declares YouTube URLs as natively supported for video parts.
 */
export function withYoutubeUrls<T extends object>(model: T): T {
  const base = (model as { supportedUrls?: unknown }).supportedUrls;
  const merged = Promise.resolve(base as Record<string, RegExp[]> | PromiseLike<Record<string, RegExp[]>> | undefined).then(
    (b) => ({ ...(b ?? {}), 'video/*': [...(b?.['video/*'] ?? []), ...YOUTUBE_URL_PATTERNS] }),
  );
  return Object.create(model, { supportedUrls: { get: () => merged } }) as T;
}

/**
 * Request middleware: ask Gemini for low media resolution when a video is
 * attached (~3x fewer tokens per second of video; plenty for judging and
 * question writing). The beta provider has no option for it yet.
 */
export function lowResVideoBody(body: string): string {
  if (!body.includes('"fileData"')) return body;
  try {
    const json = JSON.parse(body) as { generationConfig?: Record<string, unknown> };
    json.generationConfig = { ...(json.generationConfig ?? {}), mediaResolution: 'MEDIA_RESOLUTION_LOW' };
    return JSON.stringify(json);
  } catch {
    return body;
  }
}

/** A model that can watch YouTube videos, or null without a key. */
export async function getVideoModel(): Promise<LanguageModel | null> {
  if (!llmEnabled()) return null;
  try {
    const { createGoogleGenerativeAI } = await import('@ai-sdk/google');
    const provider = createGoogleGenerativeAI({
      fetch: quotaFetch('gemini', (input, init) =>
        fetch(input, init && typeof init.body === 'string' ? { ...init, body: lowResVideoBody(init.body) } : init),
      ),
    });
    return withYoutubeUrls(provider(process.env.DEEPDIVE_MODEL || DEFAULT_MODEL));
  } catch (err) {
    console.warn('[cursito] Gemini video model unavailable:', err);
    return null;
  }
}

export function youtubeFilePart(youtubeId: string) {
  return {
    type: 'file' as const,
    data: new URL(`https://www.youtube.com/watch?v=${youtubeId}`),
    mediaType: 'video/mp4',
  };
}

/* ------------------------------------------------------------------ */
/* Stage 6 – persona judge                                             */
/* ------------------------------------------------------------------ */

export const PERSONAS = [
  'Maya, 16 – spends ~3h/day on TikTok; total beginner; leaves within 10 seconds if nothing hooks her; needs to see the result early.',
  'Leo, 20 – ~3h/day of Shorts/Reels and gaming clips; learns by copying what he sees on screen; impatient with long talking-head intros.',
  'Ana, 24 – ~3h/day on Instagram/TikTok between study and work; wants a concrete, visible result fast; rewatches only if the payoff is clear.',
] as const;

export interface JudgeInput {
  youtubeId: string;
  title: string;
  channel: string;
  durationSec: number;
  description: string;
}

const judgeSchema = z.object({
  personas: z
    .array(
      z.object({
        persona: z.string().describe('First name of the persona'),
        engagement: z.number().min(0).max(100).describe('Would they keep watching? Hook, pacing, visual payoff'),
        goalReach: z.number().min(0).max(100).describe('Would this video (plus at most one more) get them to the course goal?'),
        showsSteps: z.number().min(0).max(100).describe('Does it show real, followable steps on screen?'),
        note: z.string().describe('One short sentence in their voice'),
      }),
    )
    .min(1)
    .max(3),
  summary: z.string().describe('One sentence: why this video works or does not for these learners'),
});

async function pool<T, R>(items: T[], size: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

/** Gemini watches each finalist and scores it for the three personas. [] without a key. */
export async function judgeVideos(
  skill: string,
  goal: string,
  candidates: JudgeInput[],
): Promise<JudgeVerdict[]> {
  const model = await getVideoModel();
  if (!model || candidates.length === 0) return [];
  const { judgeTimeoutMs } = getCurationConfig();
  const results = await pool(candidates, 2, async (c): Promise<JudgeVerdict | null> => {
    try {
      const { object } = await generateObject({
        model,
        schema: judgeSchema,
        temperature: 0,
        maxRetries: 1,
        abortSignal: AbortSignal.timeout(judgeTimeoutMs),
        system:
          'You are a strict learning-design reviewer. Watch the attached YouTube video and judge it for three learners aged 15–25 ' +
          'who each spend about 3 hours a day on TikTok/social media (short attention, need a hook in the first seconds, fast pacing, visible payoff). ' +
          'Score honestly from 0 to 100. Penalise long intros, talking heads without screen/hands demos, showcases that skip the steps, and off-topic content.',
        messages: [
          {
            role: 'user',
            content: [
              youtubeFilePart(c.youtubeId),
              {
                type: 'text',
                text:
                  `Course: ${skill}\nCourse goal: ${goal}\nVideo: "${c.title}" by ${c.channel} (${Math.round(c.durationSec / 60)} min).\n\nLearners:\n${PERSONAS.map((p) => `- ${p}`).join('\n')}\n\nFor each learner: would they stay engaged, would they reach the course goal with 1–2 videos, does it show real steps?`,
              },
            ],
          },
        ],
      });
      return {
        youtubeId: c.youtubeId,
        personas: object.personas.map((p) => ({ ...p, engagement: Math.round(p.engagement), goalReach: Math.round(p.goalReach), showsSteps: Math.round(p.showsSteps) })),
        summary: object.summary,
        score: verdictScore(object.personas),
      };
    } catch (err) {
      console.warn(`[cursito] judge failed for ${c.youtubeId}:`, (err as Error).message);
      return null;
    }
  });
  return results.filter((r): r is JudgeVerdict => r !== null);
}

/* ------------------------------------------------------------------ */
/* Legacy text rerank (kept for compatibility; no longer in the funnel) */
/* ------------------------------------------------------------------ */

export interface RerankInput {
  youtubeId: string;
  title: string;
  channel: string;
  durationSec: number;
  description: string;
  comments: string[];
  transcriptExcerpt: string;
}

export interface RerankResult {
  youtubeId: string;
  commentSentiment: number;
  teachesSkill: number;
  reason: string;
}

const rerankSchema = z.object({
  videos: z.array(
    z.object({
      youtubeId: z.string(),
      commentSentiment: z.number().min(0).max(100),
      teachesSkill: z.number().min(0).max(100),
      reason: z.string(),
    }),
  ),
});

/** LLM judge over text only. Returns [] on any failure. */
export async function llmRerank(skill: string, candidates: RerankInput[]): Promise<RerankResult[]> {
  const model = await getLearnModel();
  if (!model || candidates.length === 0) return [];
  const blocks = candidates
    .map(
      (c) => `### ${c.youtubeId}
Title: ${c.title}
Channel: ${c.channel}
Duration: ${Math.round(c.durationSec / 60)} min
Description: ${c.description.slice(0, 500)}
Top comments:
${c.comments
  .slice(0, 15)
  .map((t) => `- ${t.slice(0, 200).replace(/\n/g, ' ')}`)
  .join('\n')}
Transcript excerpt: ${c.transcriptExcerpt.slice(0, 2500)}`,
    )
    .join('\n\n');
  try {
    const { object } = await generateObject({
      model,
      schema: rerankSchema,
      temperature: 0,
      system:
        'You curate the single best English YouTube video for learning a skill fast. ' +
        'commentSentiment: how strongly viewers praise the explanation vs complain. ' +
        'teachesSkill: whether the video actually teaches the requested skill correctly. Return one entry per video id given.',
      prompt: `Skill: ${skill}\n\n${blocks}`,
    });
    const ids = new Set(candidates.map((c) => c.youtubeId));
    return object.videos.filter((v) => ids.has(v.youtubeId));
  } catch (err) {
    console.warn('[cursito] LLM rerank failed:', err);
    return [];
  }
}
