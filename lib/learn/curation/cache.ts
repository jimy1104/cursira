// Small async cache interface so the in-memory Map can later be swapped for
// Redis / a DB without touching callers.

export interface LearnCache {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T, ttlMs: number): Promise<void>;
  delete(key: string): Promise<void>;
}

interface Entry {
  value: unknown;
  expiresAt: number;
}

export class MemoryTtlCache implements LearnCache {
  private map = new Map<string, Entry>();
  constructor(
    private maxEntries = 500,
    private now: () => number = Date.now,
  ) {}

  async get<T>(key: string): Promise<T | undefined> {
    const e = this.map.get(key);
    if (!e) return undefined;
    if (e.expiresAt <= this.now()) {
      this.map.delete(key);
      return undefined;
    }
    // refresh LRU position
    this.map.delete(key);
    this.map.set(key, e);
    return e.value as T;
  }

  async set<T>(key: string, value: T, ttlMs: number): Promise<void> {
    this.map.delete(key);
    this.map.set(key, { value, expiresAt: this.now() + ttlMs });
    while (this.map.size > this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
  }

  async delete(key: string): Promise<void> {
    this.map.delete(key);
  }
}

const g = globalThis as unknown as { __deepDiveCache?: LearnCache };

/** Process-wide cache (survives Next.js dev hot reloads). Replace via setLearnCache. */
export function getLearnCache(): LearnCache {
  if (!g.__deepDiveCache) g.__deepDiveCache = new MemoryTtlCache();
  return g.__deepDiveCache;
}

export function setLearnCache(cache: LearnCache): void {
  g.__deepDiveCache = cache;
}

/** Dedupe concurrent identical work (e.g. two users opening the same lesson). */
const inflight = new Map<string, Promise<unknown>>();
export async function cached<T>(
  key: string,
  ttlMs: number,
  produce: () => Promise<T>,
  shouldCache: (value: T) => boolean = () => true,
): Promise<T> {
  const cache = getLearnCache();
  const hit = await cache.get<T>(key);
  if (hit !== undefined) return hit;
  const pending = inflight.get(key) as Promise<T> | undefined;
  if (pending) return pending;
  const p = (async () => {
    try {
      const value = await produce();
      if (shouldCache(value)) await cache.set(key, value, ttlMs);
      return value;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, p);
  return p;
}
