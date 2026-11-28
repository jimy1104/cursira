import 'server-only';

import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Attempt } from '../types';
import type { ProgressRecord } from './logic';
import type { ProgressStore } from './store';

interface FileShape {
  progress: Record<string, ProgressRecord>;
  attempts: Record<string, { skillSlug: string; attempts: Attempt[] }[]>;
}

/**
 * In-memory store mirrored to JSON on disk (LEARN_DATA_DIR, default ./.data).
 * Good for local dev and single-instance deployments. On Azure App Service
 * set LEARN_DATA_DIR=/home/data so it survives restarts.
 */
export class FileProgressStore implements ProgressStore {
  readonly kind = 'file' as const;
  private data: FileShape = { progress: {}, attempts: {} };
  private loaded: Promise<void>;
  private writing: Promise<void> = Promise.resolve();
  private file: string;

  constructor(
    dir = process.env.LEARN_DATA_DIR ||
      (process.env.WEBSITE_SITE_NAME ? '/home/data' : path.join(process.cwd(), '.data')),
  ) {
    this.file = path.join(dir, 'learn-progress.json');
    this.loaded = this.load();
  }

  private async load() {
    try {
      const raw = await fs.readFile(this.file, 'utf8');
      const parsed = JSON.parse(raw) as Partial<FileShape>;
      this.data = {
        progress: parsed.progress ?? {},
        attempts: parsed.attempts ?? {},
      };
    } catch {
      // First run or unreadable file: start empty.
    }
  }

  private persist() {
    const snapshot = JSON.stringify(this.data);
    this.writing = this.writing.then(async () => {
      try {
        await fs.mkdir(path.dirname(this.file), { recursive: true });
        await fs.writeFile(this.file, snapshot, 'utf8');
      } catch {
        // Read-only filesystem: fall back to the OS temp dir, else memory only.
        const fallback = path.join(os.tmpdir(), 'deep-dive', 'learn-progress.json');
        if (this.file !== fallback) {
          this.file = fallback;
          try {
            await fs.mkdir(path.dirname(fallback), { recursive: true });
            await fs.writeFile(fallback, snapshot, 'utf8');
          } catch {
            /* memory only */
          }
        }
      }
    });
    return this.writing;
  }

  async get(userId: string) {
    await this.loaded;
    const record = this.data.progress[userId];
    return record ? structuredClone(record) : null;
  }

  async save(record: ProgressRecord) {
    await this.loaded;
    this.data.progress[record.userId] = structuredClone(record);
    await this.persist();
  }

  async recordAttempts(userId: string, skillSlug: string, attempts: Attempt[]) {
    await this.loaded;
    const list = this.data.attempts[userId] ?? [];
    list.push({ skillSlug, attempts });
    this.data.attempts[userId] = list.slice(-200);
    await this.persist();
  }
}
