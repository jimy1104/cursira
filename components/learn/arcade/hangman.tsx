'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { cx } from '@/components/learn/lesson/glass';
import { isGuessable, stripAccent, toWordRounds, type WordRound } from '@/lib/learn/games/adapters';
import { Burst, DomShell, ScorePill, Shake, useKeys } from './dom-shell';
import { type PlayProps, useRounds } from './play';
import type { Summary } from './stage';
import { HangArt } from './thumbs';

/* ------------------------------------------------------------------ */
/* Cage Dive: hangman under the sea. Every wrong letter lowers the      */
/* diver's cage closer to the shark. Six misses and… chomp.             */
/* ------------------------------------------------------------------ */

const MAX_MISS = 6;
const KEYS = 'QWERTYUIOPASDFGHJKLZXCVBNM'.split('');
const DIGITS = '1234567890'.split('');
const AIR = [0, 1, 2, 3, 4, 5];

export function Hangman(props: PlayProps) {
  const [summary, setSummary] = useState<Summary | null>(null);
  return (
    <DomShell
      title="Cage Dive"
      tagline="Guess the answer letter by letter. Each miss drops the cage closer to the hungry shark!"
      art={<HangArt />}
      accent="from-sky-300 to-indigo-400"
      bg="bg-gradient-to-b from-[#0b5a86] via-[#073a63] to-[#041a33]"
      help={[
        { keys: 'A–Z 0–9', touch: 'Tap keys', what: 'Guess a letter or digit' },
        { keys: '?', touch: '💡', what: 'Hint: reveal one letter (costs points)' },
      ]}
      summary={summary}
      onDone={props.onDone}
    >
      <Board {...props} onFinish={setSummary} />
    </DomShell>
  );
}

function letterKey(ch: string) {
  return stripAccent(ch).toUpperCase();
}

function Board(props: PlayProps & { onFinish: (s: Summary) => void }) {
  const { rounds, report, settle } = useRounds(props, (q, _pool, rng) => toWordRounds(q, rng, 2));
  const [idx, setIdx] = useState(0);
  const [guessed, setGuessed] = useState<string[]>([]);
  const [score, setScore] = useState(0);
  const [shake, setShake] = useState(0);
  const [burst, setBurst] = useState(0);
  const [hints, setHints] = useState(0);
  const round: WordRound | undefined = rounds[idx];

  const letters = round ? Array.from(round.answer) : [];
  const needed = new Set(letters.filter(isGuessable).map(letterKey));
  const misses = guessed.filter((g) => !needed.has(g)).length;
  const solved = round ? [...needed].every((l) => guessed.includes(l)) : false;
  const lost = misses >= MAX_MISS;
  const over = solved || lost;

  const guess = (L: string) => {
    if (!round || over || guessed.includes(L)) return;
    const next = [...guessed, L];
    setGuessed(next);
    if (needed.has(L)) {
      const count = letters.filter((c) => letterKey(c) === L).length;
      setScore((s) => s + 20 * count);
      if ([...needed].every((l) => next.includes(l))) {
        const m = next.filter((g) => !needed.has(g)).length;
        report(round, true);
        setScore((s) => s + 200 + (MAX_MISS - m) * 50 - hints * 40);
        setBurst((b) => b + 1);
      }
    } else {
      setShake((s) => s + 1);
      if (next.filter((g) => !needed.has(g)).length >= MAX_MISS) report(round, false);
    }
  };

  const hint = () => {
    if (!round || over) return;
    const missing = [...needed].filter((l) => !guessed.includes(l));
    if (!missing.length) return;
    setHints((h) => h + 1);
    guess(missing[Math.floor(Math.random() * missing.length)]);
  };

  const next = () => {
    if (idx + 1 >= rounds.length) {
      const { correct, total } = settle();
      props.onFinish({ score, correct, total });
      return;
    }
    setIdx(idx + 1);
    setGuessed([]);
    setHints(0);
  };

  useKeys((e) => {
    if (over && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      next();
      return;
    }
    if (e.key === '?') return hint();
    const k = letterKey(e.key);
    if (/^[A-Z0-9]$/.test(k) && !e.metaKey && !e.ctrlKey) guess(k);
  });

  if (!round) return null;
  const drop = misses / MAX_MISS;
  const hasDigits = letters.some((c) => /[0-9]/.test(c));
  const tokens = round.answer.split(' ').map((word, wi) => ({
    id: `w${wi}`,
    chars: Array.from(word).map((ch, ci) => ({ id: `w${wi}c${ci}`, ch })),
  }));

  return (
    <div className="flex min-h-[30rem] flex-col gap-3 p-3 sm:p-5">
      <div className="flex items-center justify-between">
        <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-widest">
          Word {idx + 1}/{rounds.length}
        </span>
        <ScorePill score={score} />
      </div>
      <div className="flex flex-col items-stretch gap-3 sm:flex-row">
        {/* Scene */}
        <Shake trigger={shake} className="relative h-56 shrink-0 overflow-hidden rounded-2xl bg-gradient-to-b from-sky-700/40 to-slate-950/60 ring-1 ring-white/10 sm:h-auto sm:w-64">
          <CageScene drop={drop} lost={lost} solved={solved} />
          <div className="absolute bottom-2 left-2 flex gap-1">
            {AIR.map((i) => (
              <span key={`air${i}`} className={cx('size-3 rounded-full', i < MAX_MISS - misses ? 'bg-cyan-200' : 'bg-white/15')} />
            ))}
          </div>
          <span className="absolute bottom-1.5 right-2 text-[10px] font-semibold text-white/70">air</span>
        </Shake>
        {/* Clue + word */}
        <div className="flex flex-1 flex-col gap-3">
          <p className="rounded-2xl bg-white/10 px-4 py-3 text-base font-semibold leading-snug sm:text-lg">{round.prompt}</p>
          {round.hint && <p className="-mt-1 text-xs text-white/60">Hint: {round.hint}</p>}
          <div className="relative flex flex-wrap justify-center gap-x-3 gap-y-2 py-2">
            {tokens.map(({ id: wid, chars }) => (
              <div key={wid} className="flex gap-1">
                {chars.map(({ id: cid, ch }) => {
                  const g = isGuessable(ch);
                  const shown = !g || guessed.includes(letterKey(ch)) || lost;
                  return (
                    <motion.span
                      key={cid}
                      initial={false}
                      animate={shown && g ? { rotateY: [90, 0], scale: [1.3, 1] } : {}}
                      className={cx(
                        'flex h-10 min-w-7 items-center justify-center rounded-lg px-1 text-xl font-black uppercase sm:h-12 sm:min-w-9 sm:text-2xl',
                        g ? 'border-b-4 border-cyan-200 bg-white/10' : 'text-white/80',
                        lost && g && !guessed.includes(letterKey(ch)) && 'text-rose-300',
                      )}
                    >
                      {shown ? ch : ''}
                    </motion.span>
                  );
                })}
              </div>
            ))}
            {burst > 0 && solved && <Burst key={burst} />}
          </div>
          <AnimatePresence>
            {over && (
              <motion.div
                initial={{ y: 10, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="flex items-center justify-between gap-2 rounded-2xl bg-slate-950/40 px-4 py-2"
              >
                <span className={cx('font-extrabold', solved ? 'text-emerald-300' : 'text-rose-300')}>
                  {solved ? 'Cage pulled up — you escaped! 🎉' : `Chomp! It was “${round.answer}”.`}
                </span>
                <button
                  type="button"
                  onClick={next}
                  className="min-h-11 rounded-full bg-gradient-to-r from-cyan-300 to-sky-400 px-5 font-black text-slate-950"
                >
                  {idx + 1 >= rounds.length ? 'Finish →' : 'Next →'}
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      {/* Keyboard */}
      <div className="mx-auto grid w-full max-w-xl grid-cols-[repeat(10,minmax(0,1fr))] gap-1 sm:gap-1.5">
        {(hasDigits ? [...DIGITS, ...KEYS] : KEYS).map((k) => {
          const used = guessed.includes(k);
          const hit = used && needed.has(k);
          return (
            <motion.button
              type="button"
              key={k}
              disabled={used || over}
              onClick={() => guess(k)}
              whileTap={{ scale: 0.85 }}
              className={cx(
                'h-10 rounded-lg text-sm font-black shadow sm:h-11',
                hit
                  ? 'bg-emerald-300 text-slate-900'
                  : used
                    ? 'bg-rose-400/40 text-white/40'
                    : 'bg-white text-slate-900 hover:bg-cyan-100',
              )}
            >
              {k}
            </motion.button>
          );
        })}
        <button
          type="button"
          onClick={hint}
          disabled={over}
          className="col-span-2 h-10 rounded-lg bg-amber-300 text-sm font-black text-slate-900 disabled:opacity-40 sm:h-11"
        >
          💡 Hint
        </button>
      </div>
    </div>
  );
}

function CageScene({ drop, lost, solved }: { drop: number; lost: boolean; solved: boolean }) {
  const cageY = solved ? -20 : 20 + drop * 120;
  return (
    <svg viewBox="0 0 200 260" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid meet" aria-hidden>
      {/* light rays */}
      <path d="M40 0 L80 260 H20z" fill="rgba(255,255,255,0.05)" />
      <path d="M140 0 L190 260 H120z" fill="rgba(255,255,255,0.05)" />
      {/* boat */}
      <path d="M50 4 h100 l-12 14 h-76z" fill="#ffb347" />
      {/* rope */}
      <motion.line x1="100" y1="16" x2="100" initial={{ y2: 20 }} animate={{ y2: cageY }} stroke="#d9c49a" strokeWidth="2.5" strokeDasharray={drop > 0.6 ? '6 3' : undefined} />
      {/* cage with diver */}
      <motion.g animate={{ y: cageY, rotate: lost ? 12 : 0 }} transition={{ type: 'spring', stiffness: 80, damping: 10 }}>
        <rect x="72" y="0" width="56" height="62" rx="6" fill="rgba(180,220,255,0.08)" stroke="#c0d0e0" strokeWidth="3" />
        {[86, 100, 114].map((x) => (
          <line key={x} x1={x} y1="0" x2={x} y2="62" stroke="#c0d0e0" strokeWidth="2" />
        ))}
        <circle cx="100" cy="26" r="10" fill="#ffd1a8" />
        <rect x="93" y="20" width="15" height="8" rx="3" fill="#5ad7ff" />
        <rect x="92" y="36" width="16" height="18" rx="6" fill="#ff5fa2" />
        <text x="100" y="-6" fontSize="14" textAnchor="middle">{lost ? '😱' : solved ? '😄' : drop > 0.5 ? '😰' : ''}</text>
      </motion.g>
      {/* shark circling below, rising with misses */}
      <motion.g
        animate={{ x: [-60, 60, -60], y: 220 - drop * 70 }}
        transition={{ x: { duration: 6, repeat: Number.POSITIVE_INFINITY, ease: 'easeInOut' }, y: { type: 'spring' } }}
      >
        <path d="M60 0 q40 -26 80 0 q-40 18 -80 0z" fill="#6d8fa8" />
        <path d="M95 -14 l8 -18 l8 18z" fill="#6d8fa8" />
        <path d="M62 0 l-18 -12 v24z" fill="#6d8fa8" />
        <path d="M70 4 q30 10 60 -2" fill="#e8f1f7" />
        <circle cx="124" cy="-4" r="2.5" fill="#05182e" />
        <path d="M118 4 l3 4 l3 -4 l3 4 l3 -4" stroke="#fff" strokeWidth="1.5" fill="none" />
      </motion.g>
      {/* seabed */}
      <path d="M0 250 q50 -10 100 0 t100 0 v10 h-200z" fill="#e9d8a6" />
    </svg>
  );
}
