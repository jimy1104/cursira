'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import './tutor.css';

/**
 * Valko is the chibi cat-eared boy (hand-drawn art in public/learn/), not the
 * learner's pixel character. Cute pose by default, sad pose when confused.
 */
export function ValkoArt({
  mood = 'idle',
  size,
  jumpKey,
}: {
  mood?: Mood;
  size: number;
  jumpKey?: number;
}) {
  const reduce = useReducedMotion();
  const sad = mood === 'confused';
  return (
    <motion.img
      key={`${sad ? 'sad' : 'cute'}-${jumpKey ?? 0}`}
      src={sad ? '/learn/valko-sad.png' : '/learn/valko-cute.png'}
      alt="Valko"
      width={size}
      height={size}
      draggable={false}
      className="h-full w-full select-none object-cover"
      style={{ objectPosition: sad ? '12% 70%' : '50% 62%' }}
      initial={reduce || !jumpKey ? false : { y: 0 }}
      animate={reduce || !jumpKey ? undefined : { y: [0, -10, 0], scale: [1, 1.06, 1] }}
      transition={{ duration: 0.5 }}
    />
  );
}

export type Mood = 'idle' | 'thinking' | 'happy' | 'confused' | 'love';

const MOOD_LINE: Record<Mood, string> = {
  idle: 'is all ears 👂',
  thinking: 'is thinking really hard…',
  happy: 'is SO happy!!',
  confused: 'is a little confused',
  love: 'loves learning with you 💖',
};

/** Valko in a porthole, reacting to the conversation. */
export function ValkoHeader({ mood, jump, subtitle }: { mood: Mood; jump: number; subtitle?: ReactNode }) {
  const reduce = useReducedMotion();
  const anim = reduce
    ? undefined
    : mood === 'thinking'
      ? { rotate: [0, -8, 0, -8, 0], transition: { duration: 2, repeat: Number.POSITIVE_INFINITY } }
      : mood === 'confused'
        ? { x: [0, -5, 5, -3, 0], rotate: [0, -6, 6, 0], transition: { duration: 0.7 } }
        : { rotate: 0, x: 0 };
  return (
    <div className="relative z-[1] flex items-center gap-3">
      <motion.div animate={anim} className="tv-porthole size-[72px] shrink-0 sm:size-20">
        <ValkoArt mood={mood} size={86} jumpKey={jump} />
        {mood === 'confused' && <Floaty text="?" />}
        {(mood === 'happy' || mood === 'love') && <Floaty text="♥" />}
      </motion.div>
      <div className="min-w-0">
        <p className="text-lg font-extrabold leading-tight text-white">
          Valko <span className="text-sm font-semibold text-pink-200">{MOOD_LINE[mood]}</span>
        </p>
        {subtitle && <div className="mt-0.5 text-xs text-pink-50/80">{subtitle}</div>}
      </div>
    </div>
  );
}

function Floaty({ text }: { text: string }) {
  return (
    <motion.span
      aria-hidden
      className="absolute right-1 top-0 text-lg font-black text-pink-500 drop-shadow"
      initial={{ opacity: 0, y: 6, scale: 0.6 }}
      animate={{ opacity: [0, 1, 1, 0], y: [6, -4, -10, -16], scale: [0.6, 1.1, 1, 0.9] }}
      transition={{ duration: 1.8, repeat: Number.POSITIVE_INFINITY, repeatDelay: 0.6 }}
    >
      {text}
    </motion.span>
  );
}

export interface ChatMessage {
  id: string;
  from: 'valko' | 'me';
  content: ReactNode;
}

export function ChatLog({ messages, typing }: { messages: ChatMessage[]; typing: boolean }) {
  return (
    <div className="relative z-[1] flex flex-col gap-3" aria-live="polite">
      <AnimatePresence initial={false}>
        {messages.map((m) => (
          <motion.div
            key={m.id}
            layout
            initial={{ opacity: 0, y: 12, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className={m.from === 'me' ? 'flex justify-end' : 'flex items-end gap-2'}
          >
            {m.from === 'valko' && <MiniValko />}
            <div className={`tv-bubble ${m.from === 'me' ? 'tv-bubble-me' : 'tv-bubble-valko'}`}>
              {m.from === 'valko' && <span className="tv-name">Valko 🐾</span>}
              <div>{m.content}</div>
            </div>
          </motion.div>
        ))}
        {typing && (
          <motion.div
            key="typing"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="flex items-end gap-2"
          >
            <MiniValko />
            <div className="tv-bubble tv-bubble-valko flex items-center gap-2" aria-label="Valko is typing">
              <span className="tv-paws" aria-hidden>
                <i />
                <i />
                <i />
              </span>
              <span className="text-xs font-bold text-pink-400">thinking</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MiniValko() {
  return (
    <span className="tv-porthole mb-1 size-9 shrink-0" aria-hidden>
      <ValkoArt size={42} />
    </span>
  );
}

/** Hearts + sparkles burst (mastery). */
export function HeartBurst({ show }: { show: boolean }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => ({
        id: i,
        x: (i * 53) % 100,
        d: 0.1 + ((i * 37) % 10) / 20,
        e: ['💖', '✨', '💗', '⭐', '🐾', '💜'][i % 6],
        drift: ((i * 29) % 60) - 30,
      })),
    [],
  );
  if (!show) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-[2] overflow-hidden" aria-hidden>
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          className="tv-heart"
          style={{ left: `${p.x}%`, bottom: -20 }}
          initial={{ y: 0, opacity: 0, scale: 0.6 }}
          animate={{ y: -420, x: p.drift, opacity: [0, 1, 1, 0], scale: [0.6, 1.2, 1] }}
          transition={{ duration: 2.4, delay: p.d, ease: 'easeOut' }}
        >
          {p.e}
        </motion.span>
      ))}
    </div>
  );
}

const NICKNAMES = ['Pancake', 'Mochi', 'Bubble', 'Sprout', 'Biscuit', 'Pudding', 'Starfish', 'Noodle', 'Muffin', 'Peanut'];

/** The learner's display name, or a cute nickname that stays the same. */
export function useNickname(displayName?: string | null): string {
  const [nick, setNick] = useState('Pancake');
  useEffect(() => {
    try {
      let n = window.localStorage.getItem('cursito:nickname');
      if (!n) {
        n = NICKNAMES[Math.floor(Math.random() * NICKNAMES.length)];
        window.localStorage.setItem('cursito:nickname', n);
      }
      setNick(n);
    } catch {
      // storage blocked: keep Pancake
    }
  }, []);
  return displayName?.trim() || nick;
}

/** "{name}" → name, bolded. */
export function withName(text: string, name: string): ReactNode {
  const parts = text.split('{name}');
  return parts.map((p, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: static split
    <span key={i}>
      {p}
      {i < parts.length - 1 && <strong className="text-pink-500">{name}</strong>}
    </span>
  ));
}
