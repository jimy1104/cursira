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

/**
 * Memory cache mirrored to JSON files so curated videos and lessons survive
 * restarts and deploys (each new skill costs YouTube/Gemini quota only once).
 * On Azure App Service only /home persists, so the default dir is /home/data.
 */
export class FileBackedCache implements LearnCache {
  private mem = new MemoryTtlCache(1000);
  constructor(private dir: string) {}

  private async file(key: string) {
    const { createHash } = await import('node:crypto');
    const path = await import('node:path');
    return path.join(this.dir, `${createHash('sha1').update(key).digest('hex')}.json`);
  }

  async get<T>(key: string): Promise<T | undefined> {
    const hit = await this.mem.get<T>(key);
    if (hit !== undefined) return hit;
    try {
      const fs = await import('node:fs/promises');
      const raw = JSON.parse(await fs.readFile(await this.file(key), 'utf8')) as {
        key: string;
        value: T;
        expiresAt: number;
      };
      if (raw.key !== key || raw.expiresAt <= Date.now()) return undefined;
      await this.mem.set(key, raw.value, raw.expiresAt - Date.now());
      return raw.value;
    } catch {
      return undefined;
    }
  }

  async set<T>(key: string, value: T, ttlMs: number): Promise<void> {
    await this.mem.set(key, value, ttlMs);
    try {
      const fs = await import('node:fs/promises');
      await fs.mkdir(this.dir, { recursive: true });
      const target = await this.file(key);
      const tmp = `${target}.${process.pid}.tmp`;
      await fs.writeFile(tmp, JSON.stringify({ key, value, expiresAt: Date.now() + ttlMs }));
      await fs.rename(tmp, target);
    } catch (err) {
      console.warn('[cursito] cache write failed:', (err as Error).message);
    }
  }

  async delete(key: string): Promise<void> {
    await this.mem.delete(key);
    try {
      const fs = await import('node:fs/promises');
      await fs.unlink(await this.file(key));
    } catch {}
  }
}

export function defaultCacheDir(): string {
  const base =
    process.env.LEARN_DATA_DIR ||
    (process.env.WEBSITE_SITE_NAME ? '/home/data' : `${process.cwd()}/.data`);
  return `${base}/cache`;
}

const g = globalThis as unknown as { __deepDiveCache?: LearnCache };

/** Process-wide cache (survives hot reloads; on disk across restarts). Replace via setLearnCache. */
export function getLearnCache(): LearnCache {
  if (!g.__deepDiveCache) {
    g.__deepDiveCache =
      typeof window === 'undefined' && process.env.LEARN_CACHE !== 'memory'
        ? new FileBackedCache(defaultCacheDir())
        : new MemoryTtlCache();
  }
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
