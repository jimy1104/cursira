'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  DuelAnswer,
  DuelCredentials,
  DuelView,
} from '@/app/(learn)/api/duel/_lib/types';

const CREDS_KEY = (code: string) => `dd:duel:creds:${code}`;
const LAST_KEY = 'dd:duel:last';
const NAME_KEY = 'dd:duel:name';

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* private mode */
  }
}

export function loadCreds(code: string): DuelCredentials | null {
  const raw = safeGet(CREDS_KEY(code));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DuelCredentials;
  } catch {
    return null;
  }
}

export function saveCreds(creds: DuelCredentials) {
  safeSet(CREDS_KEY(creds.code), JSON.stringify(creds));
  safeSet(LAST_KEY, creds.code);
}

export const lastRoomCode = () => safeGet(LAST_KEY);
export const savedName = () => safeGet(NAME_KEY) ?? '';
export const saveName = (name: string) => safeSet(NAME_KEY, name);

/** Re-render every `ms` while `active` (for countdown bars). */
export function useNow(active: boolean, ms = 100) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [active, ms]);
  return now;
}

/**
 * Live duel state over Server-Sent Events + POST actions.
 * `offset` maps the local clock onto the server clock for timers.
 */
export function useDuel(code: string, creds: DuelCredentials | null) {
  const [view, setView] = useState<DuelView | null>(null);
  const [offset, setOffset] = useState(0);
  const [connection, setConnection] = useState<'connecting' | 'live' | 'lost'>(
    'connecting',
  );
  const [fatal, setFatal] = useState<string | null>(null);
  const credsRef = useRef(creds);
  credsRef.current = creds;

  useEffect(() => {
    const qs = creds
      ? `?playerId=${encodeURIComponent(creds.playerId)}&token=${encodeURIComponent(creds.token)}`
      : '';
    const es = new EventSource(`/api/duel/rooms/${code}/stream${qs}`);
    es.onopen = () => setConnection('live');
    es.onmessage = (e) => {
      try {
        const next = JSON.parse(e.data) as DuelView;
        setOffset(next.serverNow - Date.now());
        setView(next);
        setConnection('live');
      } catch {
        /* ignore malformed frame */
      }
    };
    es.addEventListener('fatal', (e) => {
      try {
        setFatal(JSON.parse((e as MessageEvent).data).error);
      } catch {
        setFatal('Room not available');
      }
      es.close();
    });
    es.onerror = () => setConnection('lost'); // EventSource retries itself
    return () => es.close();
  }, [code, creds]);

  const post = useCallback(
    async (path: 'answer' | 'action', body: Record<string, unknown>) => {
      const c = credsRef.current;
      if (!c) return null;
      const res = await fetch(`/api/duel/rooms/${code}/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId: c.playerId, token: c.token, ...body }),
      });
      return res.json().catch(() => null);
    },
    [code],
  );

  const answer = useCallback(
    (round: number, value: DuelAnswer) =>
      post('answer', { round, answer: value }) as Promise<
        { ok: true; correct: boolean; won: boolean; ms: number } | { ok: false; reason?: string } | null
      >,
    [post],
  );
  const act = useCallback(
    (action: 'ready' | 'unready' | 'rematch' | 'leave') => post('action', { action }),
    [post],
  );

  return { view, offset, connection, fatal, answer, act };
}
