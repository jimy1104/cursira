import 'server-only';

import type { Room } from './engine';

/**
 * Where duel rooms live and how changes fan out to SSE streams.
 *
 * MemoryDuelStore keeps everything in this Node process: perfect for local dev
 * and a single App Service instance (with ARR affinity on). For several
 * instances swap this for a Redis implementation (hash per room + pub/sub
 * channel `duel:<code>`) or push updates through Azure Web PubSub / SignalR.
 */
export interface DuelStore {
  get(code: string): Promise<Room | null>;
  /** Persist and notify subscribers. */
  save(room: Room): Promise<void>;
  delete(code: string): Promise<void>;
  exists(code: string): Promise<boolean>;
  subscribe(code: string, listener: (room: Room) => void): () => void;
  /** Rooms not updated since `before` (epoch ms), for cleanup. */
  staleCodes(before: number): Promise<string[]>;
}

export class MemoryDuelStore implements DuelStore {
  private rooms = new Map<string, Room>();
  private listeners = new Map<string, Set<(room: Room) => void>>();

  async get(code: string) {
    return this.rooms.get(code) ?? null;
  }

  async save(room: Room) {
    room.version += 1;
    room.updatedAt = Date.now();
    this.rooms.set(room.code, room);
    for (const listener of this.listeners.get(room.code) ?? []) {
      try {
        listener(room);
      } catch (error) {
        console.warn('[duel] listener failed', error);
      }
    }
  }

  async delete(code: string) {
    this.rooms.delete(code);
    this.listeners.delete(code);
  }

  async exists(code: string) {
    return this.rooms.has(code);
  }

  subscribe(code: string, listener: (room: Room) => void) {
    let set = this.listeners.get(code);
    if (!set) {
      set = new Set();
      this.listeners.set(code, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
    };
  }

  async staleCodes(before: number) {
    return [...this.rooms.values()]
      .filter((r) => r.updatedAt < before && r.players.every((p) => p.connections === 0))
      .map((r) => r.code);
  }
}

const g = globalThis as unknown as { __duelStore?: DuelStore };

export function getDuelStore(): DuelStore {
  if (!g.__duelStore) g.__duelStore = new MemoryDuelStore();
  return g.__duelStore;
}
