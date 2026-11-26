// Tunables for the curation engine. Every value can be overridden by env var
// so ops can adjust thresholds on Azure App Service without a redeploy.

function num(name: string, fallback: number): number {
  const raw = typeof process !== 'undefined' ? process.env[name] : undefined;
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export interface CurationConfig {
  /** Max search.list calls per skill (each costs 100 YouTube quota units). */
  maxSearchQueries: number;
  /** Results per search.list call (max 50). */
  searchResultsPerQuery: number;
  /** Candidates (passing the view gate) whose comments get fetched. */
  commentCandidates: number;
  /** Comments fetched per candidate. */
  commentsPerVideo: number;
  /** Candidates whose transcript gets fetched for relevance. */
  transcriptCandidates: number;
  /** Candidates sent to the optional LLM rerank. */
  llmRerankTop: number;
  /** View gate: candidate must be in the top (1 - quantile) of views among candidates. */
  viewGateQuantile: number;
  /** View gate absolute minimum is topicMedian * factor, clamped to [floor, ceiling]. */
  viewGateMedianFactor: number;
  viewGateFloor: number;
  viewGateCeiling: number;
  /** Videos longer than this are dropped completely (seconds). */
  hardMaxDurationSec: number;
  /** Cache TTLs (ms). */
  curateTtlMs: number;
  lessonTtlMs: number;
  /** Network timeout per HTTP request (ms). */
  httpTimeoutMs: number;
}

export function getCurationConfig(): CurationConfig {
  return {
    maxSearchQueries: num('CURATION_MAX_SEARCH_QUERIES', 4),
    searchResultsPerQuery: Math.min(50, num('CURATION_RESULTS_PER_QUERY', 25)),
    commentCandidates: num('CURATION_COMMENT_CANDIDATES', 8),
    commentsPerVideo: Math.min(100, num('CURATION_COMMENTS_PER_VIDEO', 50)),
    transcriptCandidates: num('CURATION_TRANSCRIPT_CANDIDATES', 4),
    llmRerankTop: num('CURATION_LLM_RERANK_TOP', 4),
    viewGateQuantile: num('CURATION_VIEW_GATE_QUANTILE', 0.6),
    viewGateMedianFactor: num('CURATION_VIEW_GATE_MEDIAN_FACTOR', 0.5),
    viewGateFloor: num('CURATION_VIEW_GATE_FLOOR', 10_000),
    viewGateCeiling: num('CURATION_VIEW_GATE_CEILING', 200_000),
    hardMaxDurationSec: num('CURATION_HARD_MAX_DURATION_SEC', 90 * 60),
    curateTtlMs: num('CURATION_CACHE_TTL_MS', 6 * 60 * 60 * 1000),
    lessonTtlMs: num('LESSON_CACHE_TTL_MS', 24 * 60 * 60 * 1000),
    httpTimeoutMs: num('CURATION_HTTP_TIMEOUT_MS', 8000),
  };
}

/** Score weights (sum to 1). */
export const SCORE_WEIGHTS = {
  views: 0.15,
  engagement: 0.1,
  sentiment: 0.25,
  concision: 0.25,
  relevance: 0.25,
} as const;
