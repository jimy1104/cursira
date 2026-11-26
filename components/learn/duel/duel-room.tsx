'use client';

import { AnimatePresence, motion } from 'framer-motion';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type {
  DuelAnswer,
  DuelCredentials,
  DuelView,
  PublicPlayer,
} from '@/app/(learn)/api/duel/_lib/types';
import { emitOcean } from '@/lib/learn/ocean-events';
import { MedalBadge } from '../rewards/medal-badge';
import { btnCoral, btnGhost, btnSea, glass } from '../rewards/styles';
import { DuelQuestion } from './duel-question';
import {
  loadCreds,
  saveCreds,
  saveName,
  savedName,
  useDuel,
  useNow,
} from './use-duel';

// ---------------------------------------------------------------------------

function PlayerCard({
  p,
  you,
  align,
  flash,
}: {
  p: PublicPlayer | undefined;
  you: boolean;
  align: 'left' | 'right';
  flash: 'win' | 'wrong' | null;
}) {
  if (!p) {
    return (
      <div className={`${glass} flex flex-1 items-center justify-center p-4 text-sm text-[var(--dd-muted)]`}>
        <motion.span animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Number.POSITIVE_INFINITY, duration: 1.6 }}>
          Waiting for a challenger…
        </motion.span>
      </div>
    );
  }
  return (
    <motion.div
      className={`${glass} relative flex flex-1 flex-col gap-1 p-4 ${align === 'right' ? 'items-end text-right' : ''} ${
        you ? 'dd-glass-coral' : ''
      }`}
      animate={
        flash === 'win'
          ? { scale: [1, 1.06, 1] }
          : flash === 'wrong'
            ? { x: [0, -8, 8, -5, 5, 0] }
            : {}
      }
      transition={{ duration: 0.45 }}
    >
      <div className="flex items-center gap-2 text-sm font-bold">
        <span className={`size-2 rounded-full ${p.online ? 'bg-emerald-300' : 'bg-white/30'}`} aria-hidden />
        {p.name}
        {you && <span className="rounded-full bg-white/20 px-2 text-[10px] uppercase">You</span>}
      </div>
      <motion.div
        key={p.score}
        initial={{ scale: 1.4, color: '#ffd166' }}
        animate={{ scale: 1, color: '#eaf8ff' }}
        className="dd-display text-4xl font-bold leading-none"
      >
        {p.score}
      </motion.div>
      <div className="text-[11px] text-[var(--dd-muted)]">
        {p.roundsWon} round{p.roundsWon === 1 ? '' : 's'} won
        {p.winStreak > 0 && <> · 🔥 {p.winStreak} win streak</>}
        {p.matchesWon > 0 && <> · 🏆 {p.matchesWon}</>}
      </div>
    </motion.div>
  );
}

function TimerBar({ view, now }: { view: DuelView; now: number }) {
  if (!view.phaseEndsAt || !view.roundStartedAt) return null;
  const total = view.phaseEndsAt - view.roundStartedAt;
  const left = Math.max(0, view.phaseEndsAt - now);
  const pct = total > 0 ? (left / total) * 100 : 0;
  return (
    <div className="dd-progress mb-5 h-3 overflow-hidden rounded-full bg-black/30">
      <div
        className={`h-full rounded-full transition-[width] duration-100 ease-linear ${
          pct < 25 ? 'bg-[var(--dd-danger)]' : 'bg-gradient-to-r from-[var(--dd-teal)] to-[var(--dd-aqua)]'
        }`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function FriendWaitingBanner({ text }: { text: string }) {
  return (
    <motion.div
      role="status"
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: -20, opacity: 0 }}
      className="mb-4 flex items-center justify-center gap-2 rounded-2xl border border-[var(--dd-sun)]/60 bg-[var(--dd-sun)]/20 px-4 py-3 text-center text-sm font-bold text-[var(--dd-sun)]"
    >
      <motion.span animate={{ rotate: [0, -15, 15, 0] }} transition={{ repeat: Number.POSITIVE_INFINITY, duration: 1.2 }}>
        👋
      </motion.span>
      {text}
    </motion.div>
  );
}

// ---------------------------------------------------------------------------

function JoinForm({ code, onJoined }: { code: string; onJoined: (c: DuelCredentials) => void }) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [host, setHost] = useState<DuelView | null>(null);

  useEffect(() => {
    setName(savedName());
    fetch(`/api/duel/rooms/${code}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setHost)
      .catch(() => undefined);
  }, [code]);

  async function join(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    saveName(name);
    const res = await fetch(`/api/duel/rooms/${code}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(body.error ?? 'Could not join this duel.');
      return;
    }
    saveCreds(body);
    onJoined(body);
  }

  const hostName = host?.players[0]?.name;
  return (
    <form onSubmit={join} className={`${glass} mx-auto flex max-w-md flex-col gap-4 p-6 text-center`}>
      <div className="text-5xl" aria-hidden>
        {host?.packEmoji ?? '⚔️'}
      </div>
      <h1 className="dd-display text-2xl font-bold">
        {hostName ? `${hostName} challenged you!` : `Join duel ${code}`}
      </h1>
      {host && (
        <p className="text-sm text-[var(--dd-muted)]">
          {host.packTitle} · {host.totalRounds} rounds · fastest right answer wins each round
        </p>
      )}
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={24}
        placeholder="Your diver name"
        aria-label="Your name"
        className="rounded-2xl border border-white/25 bg-black/25 px-4 py-3 text-center font-semibold text-white placeholder:text-white/50 focus:border-[var(--dd-aqua)] focus:outline-none"
      />
      <button type="submit" disabled={busy} className={btnCoral}>
        {busy ? 'Diving in…' : 'Accept the challenge'}
      </button>
      {error && <p className="text-sm text-[var(--dd-danger)]">{error}</p>}
      <Link href="/duel" className="text-xs text-[var(--dd-muted)] underline">
        Start my own duel instead
      </Link>
    </form>
  );
}

// ---------------------------------------------------------------------------

function Lobby({
  view,
  me,
  opponent,
  act,
}: {
  view: DuelView;
  me: PublicPlayer | undefined;
  opponent: PublicPlayer | undefined;
  act: (a: 'ready' | 'unready') => void;
}) {
  const [copied, setCopied] = useState(false);
  const link = typeof window !== 'undefined' ? `${window.location.origin}/duel/${view.code}` : '';

  async function share() {
    const text = `Duel me on Deep Dive (${view.packTitle})! Code ${view.code}`;
    if (navigator.share) {
      await navigator.share({ title: 'Deep Dive duel', text, url: link }).catch(() => undefined);
      return;
    }
    await navigator.clipboard.writeText(link).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="flex flex-col items-center gap-5 text-center">
      {!opponent ? (
        <>
          <p className="text-sm uppercase tracking-[0.3em] text-[var(--dd-muted)]">Share this code</p>
          <div className="flex gap-2">
            {view.code.split('').map((ch, i) => (
              <motion.span
                // biome-ignore lint/suspicious/noArrayIndexKey: code letters
                key={i}
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: i * 0.06 }}
                className="dd-display flex size-12 items-center justify-center rounded-2xl bg-white/15 text-3xl font-bold shadow-inner sm:size-14"
              >
                {ch}
              </motion.span>
            ))}
          </div>
          <button type="button" onClick={share} className={btnSea}>
            {copied ? 'Link copied!' : '🔗 Invite a friend'}
          </button>
          <p className="max-w-sm text-sm text-[var(--dd-muted)]">
            The duel starts when your friend joins and you both tap Ready.
          </p>
        </>
      ) : (
        <>
          <p className="dd-display text-2xl font-bold">
            {me?.name} <span className="text-[var(--dd-coral)]">vs</span> {opponent.name}
          </p>
          <div className="flex gap-3 text-sm">
            <span className={`rounded-full px-3 py-1 ${me?.ready ? 'bg-emerald-400/30' : 'bg-white/10'}`}>
              You: {me?.ready ? 'Ready ✓' : 'Not ready'}
            </span>
            <span className={`rounded-full px-3 py-1 ${opponent.ready ? 'bg-emerald-400/30' : 'bg-white/10'}`}>
              {opponent.name}: {opponent.ready ? 'Ready ✓' : 'Not ready'}
            </span>
          </div>
          <motion.button
            type="button"
            onClick={() => act(me?.ready ? 'unready' : 'ready')}
            className={`${me?.ready ? btnGhost : btnCoral} text-lg`}
            animate={me?.ready ? {} : { scale: [1, 1.05, 1] }}
            transition={{ repeat: Number.POSITIVE_INFINITY, duration: 1.4 }}
          >
            {me?.ready ? 'Not ready yet' : "I'm ready!"}
          </motion.button>
        </>
      )}
    </div>
  );
}

function Countdown({ view, now }: { view: DuelView; now: number }) {
  const left = Math.max(1, Math.ceil(((view.phaseEndsAt ?? now) - now) / 1000));
  return (
    <div className="flex flex-col items-center gap-2 py-10">
      <p className="text-sm uppercase tracking-[0.3em] text-[var(--dd-muted)]">
        {view.matchNumber > 1 ? `Rematch #${view.matchNumber - 1}` : 'Get ready'}
      </p>
      <AnimatePresence mode="popLayout">
        <motion.span
          key={left}
          initial={{ scale: 2.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.4, opacity: 0 }}
          className="dd-display text-8xl font-bold text-[var(--dd-sun)]"
        >
          {left}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}

function Reveal({ view }: { view: DuelView }) {
  const r = view.lastResult;
  if (!r) return null;
  const winner = view.players.find((p) => p.id === r.winnerId);
  const youWon = r.winnerId === view.you;
  return (
    <motion.div
      initial={{ scale: 0.8, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className="flex flex-col items-center gap-3 py-6 text-center"
    >
      <div className="text-6xl" aria-hidden>
        {winner ? (youWon ? '⚡' : '🐢') : '🫧'}
      </div>
      <h2 className="dd-display text-3xl font-bold">
        {winner
          ? youWon
            ? `You got it in ${((r.winnerMs ?? 0) / 1000).toFixed(1)}s!`
            : `${winner.name} was faster (${((r.winnerMs ?? 0) / 1000).toFixed(1)}s)`
          : 'Nobody got this one'}
      </h2>
      <p className="max-w-lg text-sm text-[var(--dd-muted)]">
        Answer: <span className="font-bold text-[var(--dd-text)]">{r.correctAnswer}</span>
      </p>
    </motion.div>
  );
}

function Finished({
  view,
  me,
  opponent,
  act,
}: {
  view: DuelView;
  me: PublicPlayer | undefined;
  opponent: PublicPlayer | undefined;
  act: (a: 'rematch') => void;
}) {
  const router = useRouter();
  const youWon = view.winnerId !== null && view.winnerId === view.you;
  const tie = view.winnerId === null;
  const reward = view.you ? view.rewards[view.you] : undefined;

  return (
    <div className="flex flex-col items-center gap-4 py-4 text-center">
      <motion.div
        className="text-7xl"
        initial={{ scale: 0, rotate: -30 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 12 }}
        aria-hidden
      >
        {tie ? '🤝' : youWon ? '🏆' : '🌊'}
      </motion.div>
      <h2 className="dd-display text-4xl font-bold">
        {tie ? "It's a tie!" : youWon ? 'You win the duel!' : `${opponent?.name ?? 'Your friend'} wins!`}
      </h2>
      <p className="text-[var(--dd-muted)]">
        {me?.score ?? 0} – {opponent?.score ?? 0}
      </p>

      {reward && (
        <div className="flex flex-col items-center gap-2">
          {reward.winStreak > 0 && (
            <p className="rounded-full bg-emerald-400/25 px-4 py-1 font-bold text-emerald-100">
              🔥 {reward.winStreak} win streak{reward.winStreak >= 2 ? ' — keep it alive!' : ''}
            </p>
          )}
          {reward.newMedals.length > 0 && (
            <div className="flex items-end gap-3">
              {reward.newMedals.map((m) => (
                <div key={m.id} className="flex flex-col items-center text-xs font-bold">
                  <MedalBadge medal={m} size={60} />
                  New medal: {m.title}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {!youWon && !tie && (
        <p className="text-sm text-[var(--dd-muted)]">Revenge tastes better. One more?</p>
      )}

      <div className="mt-2 flex flex-wrap justify-center gap-3">
        <motion.button
          type="button"
          onClick={() => act('rematch')}
          disabled={me?.wantsRematch}
          className={`${btnCoral} text-lg`}
          animate={opponent?.wantsRematch && !me?.wantsRematch ? { scale: [1, 1.08, 1] } : {}}
          transition={{ repeat: Number.POSITIVE_INFINITY, duration: 1 }}
        >
          {me?.wantsRematch ? 'Waiting for your friend…' : '🔁 Rematch'}
        </motion.button>
        <button type="button" onClick={() => router.push('/duel')} className={btnGhost}>
          New duel
        </button>
        <Link href="/profile" className={btnGhost}>
          My medals
        </Link>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

export function DuelRoom({ code }: { code: string }) {
  const [creds, setCreds] = useState<DuelCredentials | null>(null);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    setCreds(loadCreds(code));
    setChecked(true);
  }, [code]);

  if (!checked) return null;
  if (!creds) return <JoinForm code={code} onJoined={setCreds} />;
  return <DuelArena code={code} creds={creds} />;
}

function DuelArena({ code, creds }: { code: string; creds: DuelCredentials }) {
  const { view, offset, connection, fatal, answer, act } = useDuel(code, creds);
  const ticking = view?.status === 'question' || view?.status === 'countdown';
  const now = useNow(ticking) + offset;
  const [flash, setFlash] = useState<{ id: string; kind: 'win' | 'wrong' } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const lastRound = useRef<string>('');

  const me = view?.players.find((p) => p.id === view.you);
  const opponent = view?.players.find((p) => p.id !== view.you);

  // Reset per-round feedback, celebrate round results.
  useEffect(() => {
    if (!view) return;
    const key = `${view.matchNumber}:${view.round}:${view.status}`;
    if (key === lastRound.current) return;
    lastRound.current = key;
    if (view.status === 'question') setFeedback(null);
    if (view.status === 'reveal' && view.lastResult?.winnerId) {
      setFlash({ id: view.lastResult.winnerId, kind: 'win' });
      emitOcean(view.lastResult.winnerId === view.you ? 'correct' : 'wrong');
    }
    if (view.status === 'finished') emitOcean(view.winnerId === view.you ? 'complete' : 'idle');
  }, [view]);

  // Habit hook: tab title nudges you back when your friend is waiting.
  const friendWaiting = Boolean(
    view &&
      opponent?.online &&
      ((view.status === 'lobby' && opponent.ready && !me?.ready) ||
        (view.status === 'finished' && opponent.wantsRematch && !me?.wantsRematch)),
  );
  useEffect(() => {
    if (!friendWaiting) return;
    const original = document.title;
    let on = false;
    const id = setInterval(() => {
      on = !on;
      document.title = on ? '⚔️ Your friend is waiting!' : original;
    }, 1200);
    return () => {
      clearInterval(id);
      document.title = original;
    };
  }, [friendWaiting]);

  async function submit(a: DuelAnswer) {
    if (!view) return;
    const res = await answer(view.round, a);
    if (res && 'correct' in res) {
      if (!res.correct) {
        setFeedback('Wrong — you are locked out this round.');
        setFlash({ id: view.you ?? '', kind: 'wrong' });
        emitOcean('wrong');
      }
    } else if (res && !res.ok) {
      setFeedback(res.reason ?? 'Too late!');
    }
  }

  if (fatal) {
    return (
      <div className={`${glass} mx-auto max-w-md p-6 text-center`}>
        <p className="mb-4">{fatal}. The room may have expired.</p>
        <Link href="/duel" className={btnCoral}>
          Start a new duel
        </Link>
      </div>
    );
  }

  if (!view) {
    return (
      <div className={`${glass} mx-auto max-w-md p-8 text-center`}>Connecting to the arena…</div>
    );
  }

  const meLocked = me?.lockedOut ?? false;
  const opponentLocked = opponent?.lockedOut && view.status === 'question';

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <div className="flex items-center justify-between gap-2 text-xs text-[var(--dd-muted)]">
        <span>
          {view.packEmoji} {view.packTitle} · Room <b className="text-[var(--dd-text)]">{view.code}</b>
        </span>
        <span>
          {view.status === 'question' || view.status === 'reveal'
            ? `Round ${view.round + 1}/${view.totalRounds}`
            : connection === 'lost'
              ? 'Reconnecting…'
              : 'Live'}
        </span>
      </div>

      <div className="flex gap-3">
        <PlayerCard p={me} you align="left" flash={flash && flash.id === me?.id ? flash.kind : null} />
        <div className="dd-display flex items-center text-2xl font-bold text-[var(--dd-coral)]">VS</div>
        <PlayerCard
          p={opponent}
          you={false}
          align="right"
          flash={flash && flash.id === opponent?.id ? flash.kind : null}
        />
      </div>

      <AnimatePresence>
        {friendWaiting && (
          <FriendWaitingBanner
            text={
              view.status === 'lobby'
                ? `${opponent?.name} is ready and waiting for you!`
                : `${opponent?.name} wants a rematch!`
            }
          />
        )}
      </AnimatePresence>

      <section className={`${glass} p-5 sm:p-8`}>
        {view.status === 'lobby' && (
          <Lobby view={view} me={me} opponent={opponent} act={(a) => void act(a)} />
        )}
        {view.status === 'countdown' && <Countdown view={view} now={now} />}
        {view.status === 'question' && view.question && (
          <>
            <TimerBar view={view} now={now} />
            <DuelQuestion
              key={`${view.matchNumber}-${view.round}`}
              question={view.question}
              disabled={meLocked}
              now={now}
              onAnswer={submit}
            />
            <div className="mt-4 min-h-6 text-center text-sm">
              {feedback && <span className="text-[var(--dd-danger)]">{feedback}</span>}
              {!feedback && opponentLocked && (
                <span className="text-[var(--dd-sun)]">{opponent?.name} missed — your chance!</span>
              )}
            </div>
          </>
        )}
        {view.status === 'reveal' && <Reveal view={view} />}
        {view.status === 'finished' && (
          <Finished view={view} me={me} opponent={opponent} act={() => void act('rematch')} />
        )}
      </section>
    </div>
  );
}
