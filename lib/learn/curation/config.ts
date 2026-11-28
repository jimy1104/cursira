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

  /* ---- Funnel (research-style successive filters) ---- */
  /** Total search.list pages per skill (100 quota units each, up to 50 results). */
  searchPages: number;
  /** Results per search page (max 50). */
  searchPageSize: number;
  /** How many candidates get their comments fetched (1 unit each). */
  funnelCommentFetch: number;
  /** Survivors after each stage. */
  keepPopularity: number;
  keepSteps: number;
  keepStructure: number;
  keepTopic: number;
  /** Candidates Gemini watches in the final judge (stage 6). */
  judgeTop: number;
  judgeTimeoutMs: number;
  /** Absolute minimum views to survive the popularity stage. */
  minViews: number;
  /** Build-type skills: videos shorter than this are dropped (seconds). */
  minBuildSec: number;
  /** Trusted sources kept for the lesson. */
  sourcesKeep: number;
  sourcesTtlMs: number;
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
    curateTtlMs: num('CURATION_CACHE_TTL_MS', 24 * 60 * 60 * 1000),
    lessonTtlMs: num('LESSON_CACHE_TTL_MS', 24 * 60 * 60 * 1000),
    httpTimeoutMs: num('CURATION_HTTP_TIMEOUT_MS', 8000),
    searchPages: Math.max(1, num('CURATION_SEARCH_PAGES', 2)),
    searchPageSize: Math.min(50, Math.max(5, num('CURATION_SEARCH_PAGE_SIZE', 50))),
    funnelCommentFetch: num('CURATION_FUNNEL_COMMENT_FETCH', 100),
    keepPopularity: num('CURATION_KEEP_POPULARITY', 80),
    keepSteps: num('CURATION_KEEP_STEPS', 60),
    keepStructure: num('CURATION_KEEP_STRUCTURE', 40),
    keepTopic: num('CURATION_KEEP_TOPIC', 20),
    // Off by default: watching finalists costs ~1 Gemini request each (free tier ≈ 20/day).
    judgeTop: num('CURATION_JUDGE_TOP', 0),
    judgeTimeoutMs: num('CURATION_JUDGE_TIMEOUT_MS', 90_000),
    minViews: num('CURATION_MIN_VIEWS', 5000),
    minBuildSec: num('CURATION_MIN_BUILD_SEC', 180),
    sourcesKeep: num('SOURCES_KEEP', 5),
    sourcesTtlMs: num('SOURCES_CACHE_TTL_MS', 7 * 24 * 60 * 60 * 1000),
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
