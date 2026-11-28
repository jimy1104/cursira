'use client';

import { AnimatePresence, motion } from 'framer-motion';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PixelAvatar } from '@/components/learn/avatar/pixel-avatar';
import { cx, PrimaryButton } from '@/components/learn/lesson/glass';
import { VALKO_LOOK } from '@/lib/learn/avatar/catalog';
import { emitOcean } from '@/lib/learn/ocean-events';
import { prettifySlug } from '@/lib/learn/progress/catalog';
import type { ReviewCard } from '@/lib/learn/tutor/types';
import { type DeckResponse, tutorApi } from './api';
import './tutor.css';

const BOX_LABEL = { 1: 'Daily', 2: '7 days', 3: '15 days', 4: '30 days' } as const;

export function BoxStrip({ boxes, active }: { boxes: Record<1 | 2 | 3 | 4, number>; active?: number }) {
  return (
    <ol className="grid grid-cols-4 gap-1.5" aria-label="Leitner boxes">
      {([1, 2, 3, 4] as const).map((b) => (
        <li key={b} className={cx('rounded-2xl border px-2 py-1.5 text-center', active === b ? 'border-pink-200 bg-pink-300/30' : 'border-white/15 bg-white/[0.06]')}>
          <span className="block text-base font-black">{boxes[b]}</span>
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-white/70">
            Box {b} · {BOX_LABEL[b]}
          </span>
        </li>
      ))}
    </ol>
  );
}

const fmtDay = (iso: string) => new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

export function ReviewDeck() {
  const [deck, setDeck] = useState<DeckResponse | null>(null);
  const [error, setError] = useState(false);
  const [queue, setQueue] = useState<ReviewCard[]>([]);
  const [flipped, setFlipped] = useState(false);
  const [streak, setStreak] = useState(0);
  const [jump, setJump] = useState(0);
  const [last, setLast] = useState<{ correct: boolean; box: number } | null>(null);

  useEffect(() => {
    tutorApi
      .deck()
      .then((d) => {
        setDeck(d);
        setQueue(d.due);
      })
      .catch(() => setError(true));
  }, []);

  const card = queue[0];
  const answer = async (correct: boolean) => {
    if (!card) return;
    setFlipped(false);
    setQueue((q) => (correct ? q.slice(1) : [...q.slice(1), q[0]].slice(0, q.length)));
    emitOcean(correct ? 'correct' : 'wrong');
    if (correct) {
      setStreak((s) => s + 1);
      setJump((j) => j + 1);
    } else setStreak(0);
    try {
      const d = await tutorApi.reviewCard(card.id, correct);
      setDeck(d);
      setLast({ correct, box: d.card?.box ?? 1 });
      // A missed card goes back to box 1 but stays in today's queue once.
      if (!correct) setQueue((q) => q.map((c) => (c.id === card.id && d.card ? d.card : c)));
    } catch {
      setError(true);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 pb-12">
      <header className="flex items-center gap-3">
        <span className="tv-porthole size-16 shrink-0">
          <PixelAvatar look={VALKO_LOOK} size={74} crop="head" jumpKey={jump} />
        </span>
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-pink-200">Spaced repetition</p>
          <h1 className="dd-display text-2xl font-bold sm:text-3xl">Valko’s flashcard boxes</h1>
          <p className="text-sm text-[var(--dd-muted)]">Right → next box (7, 15, 30 days). Wrong → back to box 1 (daily).</p>
        </div>
      </header>

      {error && <p className="rounded-2xl bg-rose-400/20 px-4 py-2 text-sm">Could not reach your deck. Check your connection and reload.</p>}
      {deck && <BoxStrip boxes={deck.summary.boxes} active={last?.box} />}

      {!deck && !error && <div className="tv-chat h-56 animate-pulse" />}

      {deck && deck.summary.total === 0 && (
        <div className="tv-chat flex flex-col items-center gap-3 p-6 text-center">
          <p className="relative z-[1] text-lg font-bold">Your deck is empty 🫧</p>
          <p className="relative z-[1] max-w-sm text-sm text-pink-50/80">When you teach Valko and miss something, tap “Save this flashcard”. Valko will quiz you here at the right time.</p>
          <Link href="/deep-dive" className="relative z-[1] rounded-full bg-pink-300 px-5 py-2 text-sm font-bold text-[#4b1f3f]">
            Pick a skill
          </Link>
        </div>
      )}

      {deck && deck.summary.total > 0 && !card && (
        <div className="tv-chat flex flex-col items-center gap-2 p-6 text-center">
          <p className="relative z-[1] text-2xl">🎉</p>
          <p className="relative z-[1] text-lg font-bold">All done for today!</p>
          <p className="relative z-[1] text-sm text-pink-50/80">
            {deck.summary.nextDueAt ? `Next card comes back on ${fmtDay(deck.summary.nextDueAt)}.` : 'Come back tomorrow.'}
            {streak > 1 ? ` ${streak} in a row — purr-fect!` : ''}
          </p>
        </div>
      )}

      {card && (
        <div className="flex flex-col gap-3">
          <p className="text-center text-xs font-semibold text-white/70">
            {queue.length} {queue.length === 1 ? 'card' : 'cards'} left today · {prettifySlug(card.skillSlug)} · box {card.box}
          </p>
          <AnimatePresence mode="wait">
            <motion.button
              key={`${card.id}-${flipped}`}
              type="button"
              onClick={() => setFlipped((f) => !f)}
              initial={{ rotateY: 90, opacity: 0 }}
              animate={{ rotateY: 0, opacity: 1 }}
              exit={{ rotateY: -90, opacity: 0 }}
              transition={{ duration: 0.22 }}
              className={cx('tv-sticker min-h-48 w-full p-6 text-left', flipped && '!bg-[#eefcff]')}
              aria-label={flipped ? 'Answer (tap to see the question)' : 'Question (tap to see the answer)'}
            >
              <span className="block text-[10px] font-black uppercase tracking-widest text-pink-500">{flipped ? 'Answer' : 'Question'}</span>
              <span className="mt-2 block text-lg font-bold leading-snug text-[#3e2a1e]">{flipped ? card.back : card.front}</span>
              {!flipped && <span className="mt-4 block text-xs font-semibold text-[#a07a5a]">Say the answer out loud first, then tap to flip 🔄</span>}
            </motion.button>
          </AnimatePresence>
          {flipped ? (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => answer(false)} className="min-h-12 rounded-full border border-rose-200/50 bg-rose-400/25 font-bold text-rose-50">
                Not yet 🙀
              </button>
              <button type="button" onClick={() => answer(true)} className="min-h-12 rounded-full bg-gradient-to-r from-emerald-300 to-teal-300 font-bold text-slate-900">
                I knew it 💖
              </button>
            </div>
          ) : (
            <PrimaryButton onClick={() => setFlipped(true)}>Show answer</PrimaryButton>
          )}
        </div>
      )}
    </div>
  );
}

/** "Cards due today" widget for /deep-dive. */
export function DueCardsWidget() {
  const [deck, setDeck] = useState<DeckResponse | null>(null);
  useEffect(() => {
    tutorApi.deck().then(setDeck).catch(() => setDeck(null));
  }, []);
  const due = deck?.summary.due ?? 0;
  const total = deck?.summary.total ?? 0;
  return (
    <section aria-label="Cards due today" className="tv-chat flex items-center gap-3 p-3 sm:p-4">
      <span className="tv-porthole relative z-[1] size-14 shrink-0">
        <PixelAvatar look={VALKO_LOOK} size={64} crop="head" />
      </span>
      <div className="relative z-[1] min-w-0 flex-1">
        <p className="text-base font-extrabold leading-tight">
          {deck === null ? 'Flashcards' : due > 0 ? `${due} ${due === 1 ? 'card' : 'cards'} due today` : total ? 'No cards due today ✨' : 'Your flashcard boxes'}
        </p>
        <p className="text-xs text-pink-50/80">
          {total ? `${total} saved · boxes 1/7/15/30 days` : 'Teach Valko, save the tricky bits, review them here.'}
        </p>
      </div>
      <Link
        href="/review"
        className={cx(
          'relative z-[1] shrink-0 rounded-full px-4 py-2 text-sm font-bold',
          due > 0 ? 'bg-pink-300 text-[#4b1f3f] shadow-[0_4px_0_#e98fbb]' : 'border border-white/25 bg-white/10 text-white',
        )}
      >
        {due > 0 ? 'Review now →' : 'Open'}
      </Link>
    </section>
  );
}
