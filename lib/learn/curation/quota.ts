// Quota circuit breaker: once Google says a daily/minute quota is used up,
// stop calling that service until it resets instead of burning retries.

type Service = 'youtube' | 'gemini';

const g = globalThis as unknown as { __cursitoQuota?: Map<Service, number> };
if (!g.__cursitoQuota) g.__cursitoQuota = new Map<Service, number>();
const blocked = g.__cursitoQuota;

export class QuotaBlockedError extends Error {
  constructor(
    public service: Service,
    public until: number,
  ) {
    super(`${service} quota exhausted until ${new Date(until).toISOString()}`);
  }
}

export function quotaBlockedUntil(service: Service, now = Date.now()): number | null {
  const until = blocked.get(service);
  if (!until) return null;
  if (until <= now) {
    blocked.delete(service);
    return null;
  }
  return until;
}

export function blockQuota(service: Service, until: number) {
  const prev = blocked.get(service) ?? 0;
  if (until > prev) {
    blocked.set(service, until);
    console.warn(`[cursito] ${service} quota exhausted; pausing calls until ${new Date(until).toISOString()}`);
  }
}

/** YouTube daily quota resets at midnight Pacific time (08:00 UTC, 07:00 UTC in summer). */
export function nextPacificMidnight(now = Date.now()): number {
  const d = new Date(now);
  const reset = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 8, 5);
  return reset > now ? reset : reset + 24 * 3600 * 1000;
}

/** Parse Gemini's "Please retry in 1h6m5.7s" (or "retryDelay": "37s"). */
export function parseRetryDelayMs(text: string): number | null {
  const m = text.match(/retry in ((?:\d+h)?(?:\d+m)?(?:[\d.]+s)?)/i) ?? text.match(/"retryDelay":\s*"([\d.]+s)"/);
  if (!m?.[1]) return null;
  const h = Number(m[1].match(/(\d+)h/)?.[1] ?? 0);
  const min = Number(m[1].match(/(\d+)m(?!s)/)?.[1] ?? 0);
  const s = Number(m[1].match(/([\d.]+)s/)?.[1] ?? 0);
  const ms = ((h * 60 + min) * 60 + s) * 1000;
  return ms > 0 ? ms : null;
}

/** Decide how long to pause after a quota error body. */
export function quotaPauseMs(service: Service, status: number, body: string, now = Date.now()): number | null {
  const quota = status === 429 || (status === 403 && /quota/i.test(body));
  if (!quota) return null;
  if (service === 'youtube') return nextPacificMidnight(now) - now;
  const retry = parseRetryDelayMs(body);
  if (retry) return retry + 5000;
  // Per-day free-tier limits without a hint: wait an hour; per-minute: a minute.
  return /per day|PerDay/i.test(body) ? 3600_000 : 60_000;
}

/** fetch wrapper that refuses calls while blocked and blocks on quota errors. */
export function quotaFetch(service: Service, base: typeof fetch = fetch): typeof fetch {
  return async (input, init) => {
    const until = quotaBlockedUntil(service);
    if (until) throw new QuotaBlockedError(service, until);
    const res = await base(input, init);
    if (res.status === 429 || res.status === 403) {
      const body = await res.clone().text().catch(() => '');
      const pause = quotaPauseMs(service, res.status, body);
      if (pause) blockQuota(service, Date.now() + pause);
    }
    return res;
  };
}
