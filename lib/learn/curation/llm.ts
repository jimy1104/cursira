// Optional LLM helpers. Everything degrades gracefully when no model is configured.

import { generateObject, type LanguageModel } from 'ai';
import { z } from 'zod';

/**
 * Returns the configured model, or null when no key is set (lessons then use
 * the free deterministic generator).
 * Google Gemini via GOOGLE_GENERATIVE_AI_API_KEY (free tier in Google AI Studio).
 * DEEPDIVE_MODEL picks the Gemini model; DEEPDIVE_LLM=off disables AI.
 */
export async function getLearnModel(): Promise<LanguageModel | null> {
  if (process.env.DEEPDIVE_LLM === 'off') return null;
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) return null;
  try {
    const { google } = await import('@ai-sdk/google');
    return google(process.env.DEEPDIVE_MODEL || 'gemini-2.5-flash');
  } catch (err) {
    console.warn('[deep-dive] Gemini unavailable:', err);
    return null;
  }
}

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
  /** How much viewers praise the teaching (clarity, speed, humour), 0–100. */
  commentSentiment: number;
  /** Does the video actually teach the skill well and accurately, 0–100. */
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

/** LLM judge for the top few candidates. Returns [] on any failure. */
export async function llmRerank(
  skill: string,
  candidates: RerankInput[],
): Promise<RerankResult[]> {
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
        'Value concise, clear, accurate teaching ("if you can explain it quickly you understand it"). ' +
        'commentSentiment: how strongly viewers praise the explanation (clear, fast, finally understood, funny) vs complain (clickbait, did not explain, too long). ' +
        'teachesSkill: whether the transcript actually teaches the requested skill correctly, not just mentions it. ' +
        'Return one entry per video id given.',
      prompt: `Skill: ${skill}\n\n${blocks}`,
    });
    const ids = new Set(candidates.map((c) => c.youtubeId));
    return object.videos.filter((v) => ids.has(v.youtubeId));
  } catch (err) {
    console.warn('[deep-dive] LLM rerank failed:', err);
    return [];
  }
}
