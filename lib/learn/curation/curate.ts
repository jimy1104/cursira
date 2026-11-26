// Curation pipeline: search → hard view gate → comments → transcript relevance
// → optional LLM rerank → ranked CuratedVideo[].

import type { CuratedVideo, VideoScore } from '../types';
import { cached } from './cache';
import { getCurationConfig } from './config';
import { llmRerank } from './llm';
import { mockCuratedVideos } from './mock';
import {
  buildScore,
  commentPolarity,
  concisionScore,
  engagementScore,
  keywordRelevance,
  looksEnglish,
  rankVideos,
  sentimentScore,
  viewGateThreshold,
  viewsScore,
} from './score';
import {
  fetchTranscript,
  getTopComments,
  getVideoDetails,
  getYoutubeApiKey,
  searchVideoIds,
  transcriptText,
  type RawComment,
  type RawVideo,
  type TranscriptSegment,
} from './youtube';

export interface CurationResult {
  skill: string;
  source: 'youtube' | 'mock';
  /** Why we fell back to mock data, if we did. */
  mockReason?: string;
  viewGateThreshold: number;
  candidatesConsidered: number;
  llmReranked: boolean;
  videos: CuratedVideo[];
  /** Descriptions of the top videos (lesson fallback when no transcript). Internal. */
  descriptions?: Record<string, string>;
  generatedAt: string;
}

interface Working {
  raw: RawVideo;
  comments: RawComment[];
  transcript: TranscriptSegment[] | null;
  parts: Omit<VideoScore, 'total' | 'passedViewGate'>;
  passed: boolean;
  score: VideoScore;
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

export function isEnglishVideo(v: RawVideo): boolean {
  const lang = (v.defaultAudioLanguage ?? v.defaultLanguage ?? '').toLowerCase();
  if (lang && !lang.startsWith('en') && lang !== 'zxx') return false;
  return (
    looksEnglish(v.title) && looksEnglish(`${v.title} ${v.description.slice(0, 300)}`)
  );
}

/** Cached English transcript for a video (empty array when unavailable). */
export function getTranscript(videoId: string): Promise<TranscriptSegment[]> {
  return cached(`transcript:${videoId}`, getCurationConfig().lessonTtlMs, () =>
    fetchTranscript(videoId),
  );
}

function rescore(w: Working) {
  w.score = buildScore(w.parts, w.passed, w.raw.durationSec);
}

function pickTopComments(comments: RawComment[], n = 5): string[] {
  const positive = comments
    .map((c) => ({ ...c, p: commentPolarity(c.text) }))
    .filter((c) => c.p > 0 && c.text.length <= 280)
    .sort((a, b) => b.p * (1 + Math.log10(1 + b.likeCount)) - a.p * (1 + Math.log10(1 + a.likeCount)));
  const chosen = positive.length ? positive : [...comments].sort((a, b) => b.likeCount - a.likeCount);
  return chosen.slice(0, n).map((c) => c.text);
}

function toCurated(w: Working): CuratedVideo {
  const v = w.raw;
  return {
    youtubeId: v.youtubeId,
    title: v.title,
    channel: v.channel,
    durationSec: v.durationSec,
    viewCount: v.viewCount,
    likeCount: v.likeCount,
    commentCount: v.commentCount,
    language: 'en',
    thumbnailUrl: v.thumbnailUrl,
    score: w.score,
    topComments: pickTopComments(w.comments),
  };
}

async function runCuration(skill: string): Promise<CurationResult> {
  const cfg = getCurationConfig();
  const ids = await searchVideoIds(skill);
  const details = (await getVideoDetails(ids)).filter(
    (v) =>
      v.embeddable &&
      v.durationSec > 0 &&
      v.durationSec <= cfg.hardMaxDurationSec &&
      (v.liveBroadcastContent ?? 'none') === 'none' &&
      isEnglishVideo(v),
  );

  const threshold = viewGateThreshold(
    details.map((d) => d.viewCount),
    {
      quantile: cfg.viewGateQuantile,
      medianFactor: cfg.viewGateMedianFactor,
      floor: cfg.viewGateFloor,
      ceiling: cfg.viewGateCeiling,
    },
  );

  const work: Working[] = details.map((raw) => {
    const w: Working = {
      raw,
      comments: [],
      transcript: null,
      passed: raw.viewCount >= threshold,
      parts: {
        views: viewsScore(raw.viewCount),
        engagement: engagementScore(raw.viewCount, raw.likeCount, raw.commentCount),
        sentiment: 50,
        concision: concisionScore(raw.durationSec, raw.title, raw.description),
        relevance: keywordRelevance(skill, raw.title, raw.description),
      },
      score: undefined as unknown as VideoScore,
    };
    rescore(w);
    return w;
  });

  // Comments only for gated candidates (quota + latency).
  const forComments = rankVideos(work)
    .filter((w) => w.passed)
    .slice(0, cfg.commentCandidates);
  await Promise.all(
    forComments.map(async (w) => {
      w.comments = await getTopComments(w.raw.youtubeId, cfg.commentsPerVideo);
      w.parts.sentiment = sentimentScore(w.comments);
      rescore(w);
    }),
  );

  // Transcript relevance for the leaders.
  const forTranscript = rankVideos(forComments).slice(0, cfg.transcriptCandidates);
  await Promise.all(
    forTranscript.map(async (w) => {
      w.transcript = await getTranscript(w.raw.youtubeId).catch(() => []);
      const body = w.transcript.length
        ? transcriptText(w.transcript)
        : w.raw.description;
      w.parts.relevance = keywordRelevance(skill, w.raw.title, body);
      rescore(w);
    }),
  );

  // Optional LLM rerank of the top few.
  const top = rankVideos(forTranscript).slice(0, cfg.llmRerankTop);
  const judged = await llmRerank(
    skill,
    top.map((w) => ({
      youtubeId: w.raw.youtubeId,
      title: w.raw.title,
      channel: w.raw.channel,
      durationSec: w.raw.durationSec,
      description: w.raw.description,
      comments: w.comments.map((c) => c.text),
      transcriptExcerpt: w.transcript?.length
        ? transcriptText(w.transcript)
        : w.raw.description,
    })),
  );
  for (const j of judged) {
    const w = top.find((t) => t.raw.youtubeId === j.youtubeId);
    if (!w) continue;
    w.parts.sentiment = Math.round(0.5 * w.parts.sentiment + 0.5 * j.commentSentiment);
    w.parts.relevance = Math.round(0.4 * w.parts.relevance + 0.6 * j.teachesSkill);
    rescore(w);
  }

  const ranked = rankVideos(work);
  return {
    skill,
    source: 'youtube',
    viewGateThreshold: Math.round(threshold),
    candidatesConsidered: details.length,
    llmReranked: judged.length > 0,
    videos: ranked.map(toCurated),
    descriptions: Object.fromEntries(
      ranked.slice(0, 5).map((w) => [w.raw.youtubeId, w.raw.description]),
    ),
    generatedAt: new Date().toISOString(),
  };
}

function mockResult(skill: string, reason: string): CurationResult {
  return {
    skill,
    source: 'mock',
    mockReason: reason,
    viewGateThreshold: 0,
    candidatesConsidered: 0,
    llmReranked: false,
    videos: mockCuratedVideos(),
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Ranked videos for a skill (best first; gated videos always before ungated).
 * Without YOUTUBE_API_KEY, or if YouTube fails, returns clearly marked mock data.
 */
export async function curateSkill(skill: string): Promise<CurationResult> {
  const s = skill.trim();
  if (!getYoutubeApiKey()) return mockResult(s, 'YOUTUBE_API_KEY is not set');
  try {
    return await cached(
      `curate:${norm(s)}`,
      getCurationConfig().curateTtlMs,
      () => runCuration(s),
      (r) => r.videos.length > 0,
    );
  } catch (err) {
    console.error('[deep-dive] curation failed:', err);
    return mockResult(s, `YouTube request failed: ${(err as Error).message}`);
  }
}

/** Best video: first that passed the view gate, else the top-ranked one. */
export function pickBest(result: CurationResult): CuratedVideo | undefined {
  return result.videos.find((v) => v.score.passedViewGate) ?? result.videos[0];
}
