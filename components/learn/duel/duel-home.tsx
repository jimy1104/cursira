'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { DuelView } from '@/app/(learn)/api/duel/_lib/types';
import { btnCoral, btnSea, glass } from '../rewards/styles';
import { lastRoomCode, loadCreds, saveCreds, saveName, savedName } from './use-duel';

interface PackInfo {
  slug: string;
  title: string;
  emoji: string;
  questions: number;
}

/** /duel landing: create a room, join by code, jump back into a waiting room. */
export function DuelHome({ initialPack }: { initialPack?: string }) {
  const router = useRouter();
  const [packs, setPacks] = useState<PackInfo[]>([]);
  const [pack, setPack] = useState(initialPack ?? 'deep-dive-mixed');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<DuelView | null>(null);
  const [streak, setStreak] = useState<number | null>(null);

  useEffect(() => {
    setName(savedName());
    fetch('/api/duel/rooms')
      .then((r) => r.json())
      .then((d) => setPacks(d.packs ?? []))
      .catch(() => undefined);
    fetch('/api/progress')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setStreak(d.duel?.winStreak ?? 0))
      .catch(() => undefined);

    // Habit hook: is a friend waiting in the last room we were in?
    const last = lastRoomCode();
    const creds = last ? loadCreds(last) : null;
    if (last && creds) {
      fetch(`/api/duel/rooms/${last}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((v: DuelView | null) => {
          if (!v) return;
          const friend = v.players.find((p) => p.id !== creds.playerId);
          const pending =
            (v.status === 'lobby' && (!friend || friend.online)) ||
            (v.status === 'finished' && friend?.online && friend.wantsRematch) ||
            v.status === 'question' ||
            v.status === 'countdown' ||
            v.status === 'reveal';
          if (pending) setWaiting(v);
        })
        .catch(() => undefined);
    }
  }, []);

  async function create() {
    setBusy(true);
    setError(null);
    saveName(name);
    const res = await fetch('/api/duel/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, packSlug: pack }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setBusy(false);
      setError(body.error ?? 'Could not create a duel.');
      return;
    }
    saveCreds(body);
    router.push(`/duel/${body.code}`);
  }

  function join(e: React.FormEvent) {
    e.preventDefault();
    const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 4) {
      setError('Codes have 5 characters.');
      return;
    }
    saveName(name);
    router.push(`/duel/${clean}`);
  }

  const friend = waiting?.players.find((p) => p.id !== loadCreds(waiting.code)?.playerId);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <AnimatePresence>
        {waiting && (
          <motion.button
            type="button"
            onClick={() => router.push(`/duel/${waiting.code}`)}
            initial={{ y: -16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--dd-sun)]/60 bg-[var(--dd-sun)]/20 px-5 py-4 text-left font-bold text-[var(--dd-sun)]"
          >
            <span>
              👋{' '}
              {friend
                ? waiting.status === 'finished'
                  ? `${friend.name} wants a rematch!`
                  : `${friend.name} is waiting for you in room ${waiting.code}`
                : `Your room ${waiting.code} is still open — your friend may be on the way`}
            </span>
            <span className="shrink-0 rounded-full bg-[var(--dd-sun)] px-3 py-1 text-xs text-[#2a1006]">
              Jump back in →
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      <header className="text-center">
        <motion.div
          className="text-6xl"
          animate={{ rotate: [0, -8, 8, 0] }}
          transition={{ repeat: Number.POSITIVE_INFINITY, duration: 3 }}
          aria-hidden
        >
          ⚔️
        </motion.div>
        <h1 className="dd-display mt-2 text-4xl font-bold">Live Duel</h1>
        <p className="mx-auto mt-1 max-w-lg text-[var(--dd-muted)]">
          Same course, two divers, real time. Quick picks, picture riddles and
          match-ups — the fastest right answer takes the round.
        </p>
        {streak !== null && streak > 0 && (
          <p className="mt-3 inline-block rounded-full bg-emerald-400/25 px-4 py-1 text-sm font-bold text-emerald-100">
            🔥 You&apos;re on a {streak}-duel win streak
          </p>
        )}
      </header>

      <label className="mx-auto flex w-full max-w-sm flex-col gap-1 text-center text-xs font-bold uppercase tracking-widest text-[var(--dd-muted)]">
        Your diver name
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={24}
          placeholder="e.g. Coral Queen"
          className="rounded-2xl border border-white/25 bg-black/25 px-4 py-3 text-center text-base font-semibold normal-case tracking-normal text-white placeholder:text-white/50 focus:border-[var(--dd-aqua)] focus:outline-none"
        />
      </label>

      <div className="grid gap-5 md:grid-cols-2">
        <section className={`${glass} flex flex-col gap-4 p-6`}>
          <h2 className="dd-display text-xl font-bold">Start a duel</h2>
          <div className="grid gap-2">
            {(packs.length ? packs : [{ slug: 'deep-dive-mixed', title: 'Deep Dive Mix', emoji: '🌊', questions: 9 }]).map(
              (p) => (
                <button
                  key={p.slug}
                  type="button"
                  onClick={() => setPack(p.slug)}
                  aria-pressed={pack === p.slug}
                  className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition ${
                    pack === p.slug
                      ? 'border-[var(--dd-sun)] bg-[var(--dd-sun)]/15'
                      : 'border-white/15 bg-white/5 hover:bg-white/10'
                  }`}
                >
                  <span className="text-2xl" aria-hidden>
                    {p.emoji}
                  </span>
                  <span className="flex-1 font-semibold">{p.title}</span>
                  <span className="text-xs text-[var(--dd-muted)]">{p.questions} Qs</span>
                </button>
              ),
            )}
          </div>
          <button type="button" onClick={create} disabled={busy} className={btnCoral}>
            {busy ? 'Filling the arena…' : 'Create room'}
          </button>
        </section>

        <form onSubmit={join} className={`${glass} flex flex-col gap-4 p-6`}>
          <h2 className="dd-display text-xl font-bold">Join with a code</h2>
          <p className="text-sm text-[var(--dd-muted)]">
            Got a code from a friend? Type it here.
          </p>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            maxLength={6}
            placeholder="ABCDE"
            aria-label="Room code"
            className="dd-display rounded-2xl border border-white/25 bg-black/25 px-4 py-4 text-center text-3xl font-bold uppercase tracking-[0.4em] text-white placeholder:text-white/30 focus:border-[var(--dd-aqua)] focus:outline-none"
          />
          <button type="submit" className={btnSea}>
            Join duel
          </button>
          {error && <p className="text-center text-sm text-[var(--dd-danger)]">{error}</p>}
        </form>
      </div>
    </div>
  );
}
