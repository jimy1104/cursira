import 'server-only';

import type { Attempt } from '../types';
import type { ProgressRecord } from './logic';

/**
 * Persistence for learner progress. Two implementations:
 *  - FileProgressStore: in-memory map mirrored to a JSON file (no DB needed)
 *  - DrizzleProgressStore: Postgres via drizzle-orm (when POSTGRES_URL is set)
 */
export interface ProgressStore {
  readonly kind: 'file' | 'postgres';
  get(userId: string): Promise<ProgressRecord | null>;
  save(record: ProgressRecord): Promise<void>;
  /** Optional analytics trail; never shown as a grade. */
  recordAttempts(
    userId: string,
    skillSlug: string,
    attempts: Attempt[],
  ): Promise<void>;
}

const globalForStore = globalThis as unknown as {
  __learnProgressStore?: Promise<ProgressStore>;
};

async function createStore(): Promise<ProgressStore> {
  const mode = process.env.LEARN_PROGRESS_STORE; // 'file' | 'postgres' | unset
  if (mode !== 'file' && process.env.POSTGRES_URL) {
    try {
      const { DrizzleProgressStore } = await import('./drizzle-store');
      const store = new DrizzleProgressStore(process.env.POSTGRES_URL);
      await store.ping();
      return store;
    } catch (error) {
      console.warn(
        '[learn/progress] Postgres unavailable, falling back to file store:',
        error instanceof Error ? error.message : error,
      );
    }
  }
  const { FileProgressStore } = await import('./file-store');
  return new FileProgressStore();
}

export function getProgressStore(): Promise<ProgressStore> {
  if (!globalForStore.__learnProgressStore) {
    globalForStore.__learnProgressStore = createStore();
  }
  return globalForStore.__learnProgressStore;
}
