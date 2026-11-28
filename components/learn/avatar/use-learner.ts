'use client';

// Client-side cache of GET /api/progress shared by the top bar and /profile,
// so coins/character update everywhere after a buy, reward or edit.
import { useEffect, useSyncExternalStore } from 'react';
import type { ProgressSnapshot } from '@/lib/learn/progress/catalog';
import type { RewardGrant } from '@/lib/learn/types';

export type LearnerSnapshot = ProgressSnapshot & {
  duel?: { wins: number; winStreak: number };
  anonymous?: boolean;
};

interface State {
  data: LearnerSnapshot | null;
  error: string | null;
}

let state: State = { data: null, error: null };
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();
const rewardListeners = new Set<(g: RewardGrant) => void>();

function setState(next: Partial<State>) {
  state = { ...state, ...next };
  for (const l of listeners) l();
}

export function refreshLearner(): Promise<void> {
  if (inflight) return inflight;
  inflight = fetch('/api/progress', { cache: 'no-store' })
    .then((r) =>
      r.ok ? r.json() : Promise.reject(new Error(String(r.status))),
    )
    .then((data: LearnerSnapshot) => setState({ data, error: null }))
    .catch(() =>
      setState({
        error: 'Could not load your progress. Try again in a moment.',
      }),
    )
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Optimistic local edit (e.g. live room color while dragging). */
export function patchLearner(fn: (d: LearnerSnapshot) => LearnerSnapshot) {
  if (state.data) setState({ data: fn(state.data) });
}

export function setLearner(data: LearnerSnapshot) {
  setState({
    data: { ...data, anonymous: data.anonymous ?? state.data?.anonymous },
  });
}

/** POST JSON to a progress endpoint; on success the snapshot is replaced. */
export async function postLearner(
  url: string,
  body: unknown,
): Promise<{ ok: true; data: LearnerSnapshot } | { ok: false; error: string }> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok)
      return { ok: false, error: json.error ?? 'Something went wrong.' };
    setLearner(json);
    if (json.reward)
      for (const l of rewardListeners) l(json.reward as RewardGrant);
    return { ok: true, data: json };
  } catch {
    return { ok: false, error: 'You seem to be offline.' };
  }
}

/** Show the coin pop for a reward granted by another endpoint (e.g. the tutor). */
export function emitReward(g: RewardGrant) {
  for (const l of rewardListeners) l(g);
}

export function onReward(fn: (g: RewardGrant) => void) {
  rewardListeners.add(fn);
  return () => {
    rewardListeners.delete(fn);
  };
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useLearner(): State {
  const snap = useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
  useEffect(() => {
    if (!state.data && !inflight) void refreshLearner();
  }, []);
  return snap;
}
