// YouTube Data API v3 + caption fetching. Server-side only; plain fetch, no deps.

import { getCurationConfig } from './config';
import { quotaBlockedUntil, quotaPauseMs, blockQuota } from './quota';
import { parseIsoDuration } from './score';

const API = 'https://www.googleapis.com/youtube/v3';

export function getYoutubeApiKey(): string | undefined {
  return process.env.YOUTUBE_API_KEY || undefined;
}

export interface RawVideo {
  youtubeId: string;
  title: string;
  description: string;
  channel: string;
  durationSec: number;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  thumbnailUrl: string;
  defaultAudioLanguage?: string;
  defaultLanguage?: string;
  liveBroadcastContent?: string;
  embeddable: boolean;
  publishedAt?: string;
}

export interface RawComment {
  text: string;
  likeCount: number;
}

export interface TranscriptSegment {
  start: number; // seconds
  dur: number;
  text: string;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
): Promise<Response> {
  const { httpTimeoutMs } = getCurationConfig();
  return fetch(url, {
    ...init,
    signal: AbortSignal.timeout(httpTimeoutMs),
    cache: 'no-store',
  });
}

async function api<T>(path: string, params: Record<string, string | number>) {
  const blockedUntil = quotaBlockedUntil('youtube');
  if (blockedUntil) throw new YoutubeApiError(429, `quota exhausted until ${new Date(blockedUntil).toISOString()}`);
  const key = getYoutubeApiKey();
  if (!key) throw new Error('YOUTUBE_API_KEY is not set');
  const qs = new URLSearchParams(
    Object.entries(params).map(([k, v]) => [k, String(v)]),
  );
  // Key goes in a header (supported by Google APIs) so it never lands in URLs/logs.
  const res = await fetchWithTimeout(`${API}/${path}?${qs}`, {
    headers: { 'X-Goog-Api-Key': key },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const pause = quotaPauseMs('youtube', res.status, body);
    if (pause) blockQuota('youtube', Date.now() + pause);
    throw new YoutubeApiError(res.status, body.slice(0, 300));
  }
  return (await res.json()) as T;
}

export class YoutubeApiError extends Error {
  constructor(
    public status: number,
    body: string,
  ) {
    super(`YouTube API ${status}: ${body}`);
  }
}

/** Query phrasings that tend to surface concise, well-explained videos. */
export function buildQueries(skill: string): string[] {
  const s = skill.trim();
  return [
    `${s} explained`,
    `learn ${s} fast`,
    `${s} in 10 minutes`,
    `${s} tutorial for beginners`,
    `how to ${s}`,
  ];
}

interface SearchResponse {
  items?: { id?: { videoId?: string } }[];
  nextPageToken?: string;
}

/** Phrasings for the wide search (stage 1). Skill-specific ones win. */
export function buildWideQueries(skill: string, custom?: string[]): string[] {
  if (custom?.length) return custom;
  const s = skill.trim();
  return [
    `${s} tutorial step by step`,
    `how to ${s} for beginners`,
    `${s} explained`,
    `${s} full guide`,
  ];
}

/**
 * Stage 1 – search wide: spend a page budget (100 quota units per page,
 * up to 50 results each) across several phrasings, following nextPageToken
 * when there are fewer phrasings than pages. Returns unique ids in order found.
 */
export async function searchWide(
  queries: string[],
  pages: number,
  pageSize: number,
): Promise<{ ids: string[]; pagesUsed: number }> {
  const qs = queries.length ? queries : ['tutorial'];
  const tokens = new Map<string, string | undefined>(qs.map((q) => [q, undefined]));
  const exhausted = new Set<string>();
  const ids = new Set<string>();
  let used = 0;
  let firstError: unknown;
  while (used < pages) {
    const round = qs
      .filter((q) => !exhausted.has(q))
      .slice(0, pages - used);
    if (round.length === 0) break;
    used += round.length;
    const res = await Promise.allSettled(
      round.map((q) =>
        api<SearchResponse>('search', {
          part: 'snippet',
          type: 'video',
          q,
          maxResults: pageSize,
          relevanceLanguage: 'en',
          regionCode: 'US',
          videoEmbeddable: 'true',
          safeSearch: 'moderate',
          order: 'relevance',
          ...(tokens.get(q) ? { pageToken: tokens.get(q) as string } : {}),
        }),
      ),
    );
    res.forEach((r, i) => {
      const q = round[i];
      if (r.status === 'fulfilled') {
        for (const it of r.value.items ?? []) if (it.id?.videoId) ids.add(it.id.videoId);
        if (r.value.nextPageToken) tokens.set(q, r.value.nextPageToken);
        else exhausted.add(q);
      } else {
        firstError ??= r.reason;
        exhausted.add(q);
      }
    });
  }
  if (ids.size === 0 && firstError) throw firstError;
  return { ids: [...ids], pagesUsed: used };
}

/** search.list across several phrasings; returns unique video ids. */
export async function searchVideoIds(skill: string): Promise<string[]> {
  const cfg = getCurationConfig();
  const queries = buildQueries(skill).slice(0, Math.max(1, cfg.maxSearchQueries));
  // First phrasing searches both short (<4 min) and medium (4–20 min);
  // the rest search medium, the sweet spot.
  const jobs: { q: string; videoDuration: 'short' | 'medium' }[] = queries.map(
    (q) => ({ q, videoDuration: 'medium' as const }),
  );
  jobs.push({ q: queries[0], videoDuration: 'short' });

  const results = await Promise.allSettled(
    jobs.map((j) =>
      api<SearchResponse>('search', {
        part: 'snippet',
        type: 'video',
        q: j.q,
        maxResults: cfg.searchResultsPerQuery,
        relevanceLanguage: 'en',
        regionCode: 'US',
        videoDuration: j.videoDuration,
        videoEmbeddable: 'true',
        safeSearch: 'moderate',
        order: 'relevance',
      }),
    ),
  );
  const ids = new Set<string>();
  let firstError: unknown;
  for (const r of results) {
    if (r.status === 'fulfilled') {
      for (const it of r.value.items ?? [])
        if (it.id?.videoId) ids.add(it.id.videoId);
    } else firstError ??= r.reason;
  }
  if (ids.size === 0 && firstError) throw firstError;
  return [...ids];
}

interface VideosResponse {
  items?: {
    id: string;
    snippet?: {
      title?: string;
      description?: string;
      channelTitle?: string;
      defaultAudioLanguage?: string;
      defaultLanguage?: string;
      liveBroadcastContent?: string;
      publishedAt?: string;
      thumbnails?: Record<string, { url?: string } | undefined>;
    };
    contentDetails?: { duration?: string };
    statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
    status?: { embeddable?: boolean };
  }[];
}

/** videos.list in batches of 50 (1 quota unit each). */
export async function getVideoDetails(ids: string[]): Promise<RawVideo[]> {
  const out: RawVideo[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50);
    const res = await api<VideosResponse>('videos', {
      part: 'snippet,contentDetails,statistics,status',
      id: batch.join(','),
      maxResults: 50,
    });
    for (const v of res.items ?? []) {
      const th = v.snippet?.thumbnails ?? {};
      out.push({
        youtubeId: v.id,
        title: v.snippet?.title ?? '',
        description: v.snippet?.description ?? '',
        channel: v.snippet?.channelTitle ?? '',
        durationSec: parseIsoDuration(v.contentDetails?.duration),
        viewCount: Number(v.statistics?.viewCount ?? 0),
        likeCount: Number(v.statistics?.likeCount ?? 0),
        commentCount: Number(v.statistics?.commentCount ?? 0),
        thumbnailUrl:
          th.high?.url ??
          th.medium?.url ??
          th.default?.url ??
          `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
        defaultAudioLanguage: v.snippet?.defaultAudioLanguage,
        defaultLanguage: v.snippet?.defaultLanguage,
        liveBroadcastContent: v.snippet?.liveBroadcastContent,
        embeddable: v.status?.embeddable !== false,
        publishedAt: v.snippet?.publishedAt,
      });
    }
  }
  return out;
}

interface CommentThreadsResponse {
  items?: {
    snippet?: {
      topLevelComment?: {
        snippet?: { textDisplay?: string; textOriginal?: string; likeCount?: number };
      };
    };
  }[];
}

/** commentThreads.list ordered by relevance. Returns [] if comments are disabled. */
export async function getTopComments(
  videoId: string,
  max: number,
): Promise<RawComment[]> {
  try {
    const res = await api<CommentThreadsResponse>('commentThreads', {
      part: 'snippet',
      videoId,
      order: 'relevance',
      maxResults: Math.min(100, max),
      textFormat: 'plainText',
    });
    return (res.items ?? [])
      .map((it) => {
        const s = it.snippet?.topLevelComment?.snippet;
        return {
          text: (s?.textOriginal ?? s?.textDisplay ?? '').trim(),
          likeCount: s?.likeCount ?? 0,
        };
      })
      .filter((c) => c.text.length > 0);
  } catch {
    return []; // commentsDisabled (403) or quota – treat as neutral
  }
}

/* ------------------------------------------------------------------ */
/* Transcripts (no API key needed, best effort)                        */
/* ------------------------------------------------------------------ */

export function decodeEntities(s: string): string {
  return s
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(Number.parseInt(h, 16)))
    .replace(/\s+/g, ' ')
    .trim();
}

/** Parse YouTube caption XML (legacy `<text start dur>` or srv3 `<p t d>`). */
export function parseCaptionXml(xml: string): TranscriptSegment[] {
  const segs: TranscriptSegment[] = [];
  const legacy = /<text start="([\d.]+)"(?: dur="([\d.]+)")?[^>]*>([\s\S]*?)<\/text>/g;
  for (const m of xml.matchAll(legacy)) {
    const text = decodeEntities(m[3]);
    if (text) segs.push({ start: Number(m[1]), dur: Number(m[2] ?? 0), text });
  }
  if (segs.length) return segs;
  const srv3 = /<p t="(\d+)"(?: d="(\d+)")?[^>]*>([\s\S]*?)<\/p>/g;
  for (const m of xml.matchAll(srv3)) {
    const text = decodeEntities(m[3]);
    if (text)
      segs.push({ start: Number(m[1]) / 1000, dur: Number(m[2] ?? 0) / 1000, text });
  }
  return segs;
}

/** Parse `fmt=json3` caption payloads. */
export function parseCaptionJson3(json: unknown): TranscriptSegment[] {
  const events = (json as { events?: unknown[] })?.events ?? [];
  const segs: TranscriptSegment[] = [];
  for (const e of events as {
    tStartMs?: number;
    dDurationMs?: number;
    segs?: { utf8?: string }[];
  }[]) {
    if (!e.segs) continue;
    const text = decodeEntities(e.segs.map((s) => s.utf8 ?? '').join(''));
    if (text) segs.push({ start: (e.tStartMs ?? 0) / 1000, dur: (e.dDurationMs ?? 0) / 1000, text });
  }
  return segs;
}

/** Extract a JSON array that follows `"key":` in a big HTML string. */
export function extractJsonArray(html: string, key: string): unknown[] | null {
  const idx = html.indexOf(`"${key}":`);
  if (idx < 0) return null;
  const start = html.indexOf('[', idx);
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (inStr) {
      if (ch === '\\') i++;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '[') depth++;
    else if (ch === ']' && --depth === 0) {
      try {
        return JSON.parse(html.slice(start, i + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

interface CaptionTrack {
  baseUrl: string;
  languageCode?: string;
  kind?: string; // 'asr' = auto-generated
  isTranslatable?: boolean;
}

export function pickEnglishTrack(tracks: CaptionTrack[]): string | null {
  const en = (t: CaptionTrack) => (t.languageCode ?? '').toLowerCase().startsWith('en');
  const manual = tracks.find((t) => en(t) && t.kind !== 'asr');
  if (manual) return manual.baseUrl;
  const asr = tracks.find((t) => en(t));
  if (asr) return asr.baseUrl;
  const translatable = tracks.find((t) => t.isTranslatable);
  return translatable ? `${translatable.baseUrl}&tlang=en` : null;
}

const BROWSER_HEADERS = {
  'Accept-Language': 'en-US,en;q=0.9',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
  Cookie: 'CONSENT=YES+1; SOCS=CAI',
};

async function fetchTrack(baseUrl: string): Promise<TranscriptSegment[]> {
  const url = baseUrl.includes('fmt=') ? baseUrl : `${baseUrl}&fmt=json3`;
  const res = await fetchWithTimeout(url, { headers: BROWSER_HEADERS });
  if (!res.ok) return [];
  const body = await res.text();
  if (!body.trim()) return [];
  if (body.trimStart().startsWith('{')) {
    try {
      return parseCaptionJson3(JSON.parse(body));
    } catch {
      return [];
    }
  }
  return parseCaptionXml(body);
}

/**
 * Best-effort English transcript: watch-page caption tracks first, then the
 * legacy timedtext endpoint. Returns [] when YouTube blocks/omits captions —
 * callers fall back to the description.
 */
export async function fetchTranscript(videoId: string): Promise<TranscriptSegment[]> {
  try {
    const res = await fetchWithTimeout(
      `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=en`,
      { headers: BROWSER_HEADERS },
    );
    if (res.ok) {
      const html = await res.text();
      const tracks = extractJsonArray(html, 'captionTracks') as CaptionTrack[] | null;
      const url = tracks?.length ? pickEnglishTrack(tracks) : null;
      if (url) {
        const segs = await fetchTrack(url);
        if (segs.length) return segs;
      }
    }
  } catch {
    /* fall through */
  }
  for (const params of [`lang=en&v=${videoId}`, `lang=en&kind=asr&v=${videoId}`]) {
    try {
      const segs = await fetchTrack(`https://www.youtube.com/api/timedtext?${params}`);
      if (segs.length) return segs;
    } catch {
      /* try next */
    }
  }
  return [];
}

export function transcriptText(segs: TranscriptSegment[]): string {
  return segs.map((s) => s.text).join(' ');
}
