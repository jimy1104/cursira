// Curation pipeline, research-funnel style:
//   1 search wide (~200) → 2 popular & liked (~80) → 3 shows the steps (~60)
//   → 4 structure & substance (~40) → 5 on topic (~20) → 6 Gemini judge / pick (1)
// The stages are pure functions in funnel.ts; this file does the network work.

import type { CuratedVideo, FunnelStage, JudgeVerdict, Skill, VideoScore } from '../types';
import { getSampleSkill, SAMPLE_SKILLS } from '../skills';
import { cached, getLearnCache } from './cache';
import { getCurationConfig } from './config';
import { demoCandidates } from './fixtures';
import {
  type Candidate,
  combinedScore,
  type FunnelOptions,
  funnelSkillOf,
  runFunnel,
  stageFinal,
  statsScore,
} from './funnel';
import { judgeVideos } from './llm';
import { mockCuratedVideos } from './mock';
import {
  buildScore,
  commentPolarity,
  concisionScore,
  engagementScore,
  keywordRelevance,
  sentimentScore,
  viewGateThreshold,
  viewsScore,
} from './score';
import {
  buildWideQueries,
  fetchTranscript,
  getTopComments,
  getVideoDetails,
  getYoutubeApiKey,
  type RawComment,
  searchWide,
  type TranscriptSegment,
} from './youtube';

export { isEnglishVideo } from './funnel';

export interface CurationResult {
  skill: string;
  source: 'youtube' | 'mock';
  /** Why we fell back to mock data, if we did. */
  mockReason?: string;
  viewGateThreshold: number;
  candidatesConsidered: number;
  /** True when the Gemini judge (stage 6) scored the finalists. */
  llmReranked: boolean;
  videos: CuratedVideo[];
  /** "200 → 80 → 60 → 40 → 20 → 1" with reasons. */
  funnel: FunnelStage[];
  /** True when `funnel` comes from a demo run on sample data (no YouTube key). */
  funnelDemo?: boolean;
  /** Gemini verdicts for the finalists (empty without a key). */
  judge?: JudgeVerdict[];
  /** YouTube quota units this run cost (approximate). */
  quotaUnits?: number;
  /** Descriptions of the top videos (lesson fallback when no transcript). Internal. */
  descriptions?: Record<string, string>;
  generatedAt: string;
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/** Cached English transcript for a video (empty array when unavailable). */
export function getTranscript(videoId: string): Promise<TranscriptSegment[]> {
  return cached(`transcript:${videoId}`, getCurationConfig().lessonTtlMs, () =>
    fetchTranscript(videoId),
  );
}

function pickTopComments(comments: RawComment[], n = 5): string[] {
  const positive = comments
    .map((c) => ({ ...c, p: commentPolarity(c.text) }))
    .filter((c) => c.p > 0 && c.text.length <= 280)
    .sort((a, b) => b.p * (1 + Math.log10(1 + b.likeCount)) - a.p * (1 + Math.log10(1 + a.likeCount)));
  const chosen = positive.length ? positive : [...comments].sort((a, b) => b.likeCount - a.likeCount);
  return chosen.slice(0, n).map((c) => c.text);
}

/** Map a funnel candidate onto the public CuratedVideo/VideoScore contract. */
export function toCurated(c: Candidate, skill: string, passed: boolean): CuratedVideo {
  const v = c.raw;
  const parts: Omit<VideoScore, 'total' | 'passedViewGate'> = {
    views: viewsScore(v.viewCount),
    engagement: engagementScore(v.viewCount, v.likeCount, v.commentCount),
    sentiment: sentimentScore(c.comments),
    concision: c.stageScores.structure ?? concisionScore(v.durationSec, v.title, v.description),
    relevance: c.stageScores.topic ?? keywordRelevance(skill, v.title, v.description),
  };
  const score = buildScore(parts, passed, v.durationSec);
  // Total reflects the funnel's combined ranking, not the legacy weights.
  score.total = combinedScore(c);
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
    score,
    topComments: pickTopComments(c.comments),
  };
}

export function funnelOptions(queries: number): FunnelOptions {
  const cfg = getCurationConfig();
  return {
    hardMaxSec: cfg.hardMaxDurationSec,
    queries,
    pages: cfg.searchPages,
    minViews: cfg.minViews,
    minBuildSec: cfg.minBuildSec,
    keepPopularity: cfg.keepPopularity,
    keepSteps: cfg.keepSteps,
    keepStructure: cfg.keepStructure,
    keepTopic: cfg.keepTopic,
    judgeTop: cfg.judgeTop,
  };
}

async function mapPool<T>(items: T[], size: number, fn: (t: T) => Promise<void>) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (i < items.length) await fn(items[i++]);
    }),
  );
}

async function runCuration(
  title: string,
  skill?: Skill,
  cacheKey?: string,
): Promise<CurationResult> {
  const cfg = getCurationConfig();
  const fskill = funnelSkillOf(title, skill);
  const queries = buildWideQueries(title, skill?.topic?.queries);
  const { ids, pagesUsed } = await searchWide(queries, cfg.searchPages, cfg.searchPageSize);
  const details = await getVideoDetails(ids);
  let commentCalls = 0;

  const out = await runFunnel(details, fskill, funnelOptions(queries.length), {
    commentFetch: cfg.funnelCommentFetch,
    attachComments: (cands) =>
      mapPool(cands, 8, async (c) => {
        commentCalls++;
        c.comments = await getTopComments(c.raw.youtubeId, cfg.commentsPerVideo);
      }),
    // Stage 6 (Gemini watching videos) takes minutes: it runs in the
    // background after we answer — see scheduleJudge below.
  });

  const threshold = viewGateThreshold(
    out.all.map((d) => d.raw.viewCount),
    { quantile: cfg.viewGateQuantile, medianFactor: cfg.viewGateMedianFactor, floor: cfg.viewGateFloor, ceiling: cfg.viewGateCeiling },
  );
  const videos = out.ranked.map((c) => toCurated(c, title, out.popular.has(c.raw.youtubeId)));
  const result: CurationResult = {
    skill: title,
    source: 'youtube',
    viewGateThreshold: Math.round(threshold),
    candidatesConsidered: out.all.length,
    llmReranked: out.verdicts.length > 0,
    videos,
    funnel: out.funnel,
    judge: out.verdicts,
    quotaUnits: pagesUsed * 100 + Math.ceil(ids.length / 50) + commentCalls,
    descriptions: Object.fromEntries(out.ranked.slice(0, 5).map((c) => [c.raw.youtubeId, c.raw.description])),
    generatedAt: new Date().toISOString(),
  };
  if (cacheKey) scheduleJudge(cacheKey, title, skill, out, result);
  return result;
}

const judging = new Set<string>();

/**
 * Background stage 6: Gemini watches the finalists, then the cached curation
 * is replaced with the judged ranking. The next lesson request picks the new
 * winner (lesson cache keys include the video id, so it rebuilds by itself).
 */
function scheduleJudge(
  cacheKey: string,
  title: string,
  skill: Skill | undefined,
  out: Awaited<ReturnType<typeof runFunnel>>,
  fast: CurationResult,
) {
  if (judging.has(cacheKey)) return;
  const cfg = getCurationConfig();
  const topicKept = out.funnel.find((f) => f.stage === 5)?.kept ?? 0;
  const s5 = out.ranked.slice(0, topicKept);
  const finalists = s5.slice(0, cfg.judgeTop);
  if (finalists.length < 2) return;
  judging.add(cacheKey);
  void (async () => {
    try {
      const verdicts = await judgeVideos(
        title,
        skill?.project?.goal ?? skill?.description ?? `Learn ${title}`,
        finalists.map((c) => ({
          youtubeId: c.raw.youtubeId,
          title: c.raw.title,
          channel: c.raw.channel,
          durationSec: c.raw.durationSec,
          description: c.raw.description,
        })),
      );
      if (!verdicts.length) return;
      const s6 = stageFinal(s5, verdicts, cfg.judgeTop);
      const inFinal = new Set(s6.ranked);
      const ranked = [...s6.ranked, ...out.ranked.filter((c) => !inFinal.has(c))];
      const judged: CurationResult = {
        ...fast,
        llmReranked: true,
        videos: ranked.map((c) => toCurated(c, title, out.popular.has(c.raw.youtubeId))),
        funnel: fast.funnel?.map((f) => (f.stage === 6 ? s6.record : f)),
        judge: verdicts,
        descriptions: Object.fromEntries(ranked.slice(0, 5).map((c) => [c.raw.youtubeId, c.raw.description])),
        generatedAt: new Date().toISOString(),
      };
      await getLearnCache().set(cacheKey, judged, cfg.curateTtlMs);
      console.log(`[cursito] judge picked ${judged.videos[0]?.youtubeId} for "${title}"`);
    } catch (err) {
      console.warn('[cursito] background judge failed:', (err as Error).message);
    } finally {
      judging.delete(cacheKey);
    }
  })();
}

/** Demo funnel over deterministic sample data, so the UI can explain itself offline. */
export async function demoFunnel(title: string, skill?: Skill): Promise<FunnelStage[]> {
  const fskill = funnelSkillOf(title, skill);
  const { raw, comments } = demoCandidates(title, skill);
  const queries = buildWideQueries(title, skill?.topic?.queries).length;
  const out = await runFunnel(raw, fskill, funnelOptions(queries), {
    attachComments: async (cands) => {
      for (const c of cands) c.comments = comments[c.raw.youtubeId] ?? [];
    },
  });
  return out.funnel;
}

async function mockResult(skill: string, reason: string, sk?: Skill): Promise<CurationResult> {
  return {
    skill,
    source: 'mock',
    mockReason: reason,
    viewGateThreshold: 0,
    candidatesConsidered: 0,
    llmReranked: false,
    videos: mockCuratedVideos(),
    funnel: await demoFunnel(skill, sk).catch(() => []),
    funnelDemo: true,
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Ranked videos for a skill (best first). Pass the catalog Skill (or let it be
 * looked up by title) to use its topic filter and search phrasings.
 * Without YOUTUBE_API_KEY, or if YouTube fails, returns clearly marked mock data.
 */
export async function curateSkill(skill: string, catalogSkill?: Skill): Promise<CurationResult> {
  const s = skill.trim();
  const sk = catalogSkill ?? findSkillByTitle(s);
  if (!getYoutubeApiKey()) return mockResult(s, 'YOUTUBE_API_KEY is not set', sk);
  try {
    const key = `curate:v2:${norm(s)}:${sk?.slug ?? ''}`;
    return await cached(
      key,
      getCurationConfig().curateTtlMs,
      () => runCuration(s, sk, key),
      (r) => r.videos.length > 0,
    );
  } catch (err) {
    console.error('[cursito] curation failed:', err);
    return mockResult(s, `YouTube request failed: ${(err as Error).message}`, sk);
  }
}

function findSkillByTitle(title: string): Skill | undefined {
  const t = norm(title);
  const slug = t.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return SAMPLE_SKILLS.find((k) => norm(k.title) === t) ?? getSampleSkill(slug);
}

/** Best video: first that passed the popularity gate, else the top-ranked one. */
export function pickBest(result: CurationResult): CuratedVideo | undefined {
  // The funnel already ranks its winner first.
  if (result.source === 'youtube' && result.funnel?.length) return result.videos[0];
  return result.videos.find((v) => v.score.passedViewGate) ?? result.videos[0];
}

export { statsScore };
