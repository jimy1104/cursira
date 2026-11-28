'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { cx } from '@/components/learn/lesson/glass';
import { type ChoiceRound, toChoiceRounds } from '@/lib/learn/games/adapters';
import { Burst, DomShell, ScorePill, Shake, useKeys } from './dom-shell';
import { ANSWER_COLORS, LETTERS } from './engine';
import { type PlayProps, useRounds } from './play';
import type { Summary } from './stage';
import { ShowArt } from './thumbs';

/* ------------------------------------------------------------------ */
/* Deep Sea Showdown: TV game-show quiz with a countdown, a points      */
/* ladder and three lifelines (50:50, double points, extra time).       */
/* ------------------------------------------------------------------ */

const TIME = 20;

export function GameShow(props: PlayProps & { title?: string; tagline?: string }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  return (
    <DomShell
      title={props.title ?? 'Deep Sea Showdown'}
      tagline={
        props.tagline ??
        'Lights, camera, answer! Beat the clock, use your lifelines wisely and climb the points ladder.'
      }
      art={<ShowArt />}
      accent="from-violet-300 to-fuchsia-400"
      bg="bg-[radial-gradient(ellipse_at_top,#3b1f7a_0%,#160b3a_55%,#07051c_100%)]"
      help={[
        { keys: '1–4 / A–D', touch: 'Tap', what: 'Lock in an answer' },
        { keys: 'F · X · T', touch: 'Lifelines', what: '50:50 · Double points · +15 seconds (once each)' },
      ]}
      summary={summary}
      onDone={props.onDone}
    >
      <ShowFloor {...props} onFinish={setSummary} />
    </DomShell>
  );
}

function ShowFloor(props: PlayProps & { onFinish: (s: Summary) => void }) {
  const { rounds, report, settle } = useRounds(props, (q, pool, rng) => toChoiceRounds(q, pool, rng));
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [left, setLeft] = useState(TIME);
  const [hidden, setHidden] = useState<number[]>([]);
  const [double, setDouble] = useState(false);
  const [used, setUsed] = useState({ fifty: false, double: false, time: false });
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [shake, setShake] = useState(0);
  const [burst, setBurst] = useState(0);
  const [gain, setGain] = useState<number | null>(null);
  const timerRef = useRef<number>(0);
  const round: ChoiceRound | undefined = rounds[idx];

  // Countdown.
  useEffect(() => {
    if (picked !== null || !round) return;
    timerRef.current = window.setInterval(() => setLeft((l) => Math.max(0, l - 0.1)), 100);
    return () => window.clearInterval(timerRef.current);
  }, [picked, round]);

  useEffect(() => {
    if (left <= 0 && picked === null && round) choose(-1);
  });

  const choose = (i: number) => {
    if (!round || picked !== null || hidden.includes(i)) return;
    window.clearInterval(timerRef.current);
    setPicked(i);
    const ok = i === round.answerIndex;
    report(round, ok);
    if (ok) {
      const pts = Math.round((100 + left * 10) * (double ? 2 : 1) * (1 + Math.min(streak, 5) * 0.1));
      setScore((s) => s + pts);
      setGain(pts);
      setStreak((s) => s + 1);
      setBurst((b) => b + 1);
    } else {
      setGain(null);
      setStreak(0);
      setShake((s) => s + 1);
    }
  };

  const next = () => {
    if (idx + 1 >= rounds.length) {
      const { correct, total } = settle();
      props.onFinish({ score, correct, total });
      return;
    }
    setIdx(idx + 1);
    setPicked(null);
    setLeft(TIME);
    setHidden([]);
    setDouble(false);
    setGain(null);
  };

  const fifty = () => {
    if (used.fifty || !round || picked !== null) return;
    const wrong = round.options.map((_, i) => i).filter((i) => i !== round.answerIndex);
    setHidden(wrong.sort(() => Math.random() - 0.5).slice(0, Math.max(0, wrong.length - 1)));
    setUsed((u) => ({ ...u, fifty: true }));
  };
  const dbl = () => {
    if (used.double || picked !== null) return;
    setDouble(true);
    setUsed((u) => ({ ...u, double: true }));
  };
  const more = () => {
    if (used.time || picked !== null) return;
    setLeft((l) => l + 15);
    setUsed((u) => ({ ...u, time: true }));
  };

  useKeys((e) => {
    const k = e.key.toLowerCase();
    if (picked !== null && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      next();
      return;
    }
    const n = '1234'.indexOf(k) >= 0 ? '1234'.indexOf(k) : 'abcd'.indexOf(k);
    if (n >= 0 && round && n < round.options.length) choose(n);
    if (k === 'f') fifty();
    if (k === 'x') dbl();
    if (k === 't') more();
  });

  if (!round) return null;
  const frac = Math.min(1, left / TIME);
  const ladder = rounds.map((_, i) => (i + 1) * 100);

  return (
    <Shake trigger={shake} className="relative flex min-h-[30rem] flex-col gap-3 p-3 sm:p-5">
      {/* Spotlights */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <motion.div
          className="absolute -top-10 left-[10%] h-[140%] w-24 origin-top bg-gradient-to-b from-amber-100/25 to-transparent blur-md"
          animate={{ rotate: [-14, 10, -14] }}
          transition={{ duration: 6, repeat: Number.POSITIVE_INFINITY, ease: 'easeInOut' }}
        />
        <motion.div
          className="absolute -top-10 right-[10%] h-[140%] w-24 origin-top bg-gradient-to-b from-sky-100/25 to-transparent blur-md"
          animate={{ rotate: [12, -10, 12] }}
          transition={{ duration: 7, repeat: Number.POSITIVE_INFINITY, ease: 'easeInOut' }}
        />
      </div>
      {/* Top bar */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-widest">
          Q{idx + 1}/{rounds.length}
        </span>
        <div className="flex items-center gap-2">
          {streak >= 2 && (
            <span className="rounded-full bg-gradient-to-r from-amber-300 to-rose-400 px-2.5 py-1 text-xs font-black text-slate-900">
              🔥 {streak}
            </span>
          )}
          <ScorePill score={score} />
        </div>
      </div>
      <div className="relative z-10 flex flex-1 gap-4">
        <div className="flex flex-1 flex-col gap-3">
          {/* Host + timer */}
          <div className="flex items-center gap-3">
            <motion.div
              className="h-16 w-20 shrink-0"
              animate={{ y: [0, -4, 0], rotate: picked === null ? [0, -3, 3, 0] : 0 }}
              transition={{ duration: 2, repeat: Number.POSITIVE_INFINITY }}
            >
              <ShowArt />
            </motion.div>
            <div className="relative rounded-2xl bg-white/10 px-3 py-2 text-xs text-white/90 ring-1 ring-white/15">
              {picked === null
                ? double
                  ? 'Double points are ON! Make it count…'
                  : `For ${ladder[idx]}+ points…`
                : picked === round.answerIndex
                  ? 'CORRECT! The crowd goes wild! 🎉'
                  : picked === -1
                    ? 'Time is up!'
                    : 'Ooh, so close… not this time.'}
            </div>
            <TimerRing frac={frac} left={left} />
          </div>
          {/* Question card */}
          <motion.div
            key={round.id}
            initial={{ rotateX: 90, opacity: 0 }}
            animate={{ rotateX: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 160, damping: 18 }}
            className="relative rounded-2xl border-2 border-amber-200/60 bg-gradient-to-b from-indigo-900/90 to-violet-950/90 px-4 py-5 text-center shadow-[0_0_30px_rgba(168,139,255,0.35)]"
          >
            <p className="text-lg font-extrabold leading-snug sm:text-xl">{round.prompt}</p>
            {round.hint && <p className="mt-1 text-xs text-white/60">Hint: {round.hint}</p>}
            <AnimatePresence>
              {gain && (
                <motion.span
                  initial={{ y: 0, opacity: 0, scale: 0.5 }}
                  animate={{ y: -30, opacity: 1, scale: 1.2 }}
                  exit={{ opacity: 0 }}
                  className="absolute -top-2 right-4 text-2xl font-black text-amber-300 drop-shadow"
                >
                  +{gain}
                </motion.span>
              )}
            </AnimatePresence>
            {burst > 0 && picked === round.answerIndex && <Burst key={burst} />}
          </motion.div>
          {/* Answers */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            {round.options.map((o, i) => {
              const gone = hidden.includes(i);
              const reveal = picked !== null;
              const isAns = i === round.answerIndex;
              return (
                <motion.button
                  type="button"
                  key={`${round.id}-${o}`}
                  disabled={reveal || gone}
                  onClick={() => choose(i)}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{
                    opacity: gone ? 0.15 : reveal && !isAns && picked !== i ? 0.45 : 1,
                    y: 0,
                    scale: reveal && isAns ? [1, 1.06, 1] : 1,
                  }}
                  transition={{ delay: reveal ? 0 : i * 0.07 }}
                  whileHover={reveal || gone ? undefined : { scale: 1.03 }}
                  whileTap={reveal || gone ? undefined : { scale: 0.96 }}
                  className={cx(
                    'flex min-h-14 items-center gap-3 rounded-2xl border-2 px-3 py-2 text-left font-bold text-slate-950 shadow-lg',
                    reveal && isAns
                      ? 'border-white bg-emerald-300 ring-4 ring-emerald-300/50'
                      : reveal && picked === i
                        ? 'border-white bg-rose-400'
                        : 'border-white/40',
                  )}
                  style={!reveal || (!isAns && picked !== i) ? { background: ANSWER_COLORS[i % ANSWER_COLORS.length] } : undefined}
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-950/80 text-sm font-black text-white">
                    {LETTERS[i]}
                  </span>
                  <span className="leading-tight">{o}</span>
                </motion.button>
              );
            })}
          </div>
          {/* Lifelines / next */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <Lifeline label="50:50" hot="F" used={used.fifty} onClick={fifty} />
              <Lifeline label="×2" hot="X" used={used.double} onClick={dbl} active={double} />
              <Lifeline label="+15s" hot="T" used={used.time} onClick={more} />
            </div>
            {picked !== null && (
              <motion.button
                type="button"
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                onClick={next}
                className="min-h-11 rounded-full bg-gradient-to-r from-amber-300 to-orange-400 px-6 font-black text-slate-950 shadow-lg"
              >
                {idx + 1 >= rounds.length ? 'Final score →' : 'Next question →'}
              </motion.button>
            )}
          </div>
        </div>
        {/* Points ladder (wide screens) */}
        <ol className="hidden w-28 flex-col-reverse justify-end gap-1 sm:flex">
          {ladder.map((p, i) => (
            <li
              key={p}
              className={cx(
                'rounded-lg px-2 py-1 text-right text-xs font-black tabular-nums',
                i === idx ? 'bg-amber-300 text-slate-900' : i < idx ? 'bg-white/15 text-amber-200' : 'bg-white/5 text-white/50',
              )}
            >
              {i + 1} · {p}
            </li>
          ))}
        </ol>
      </div>
    </Shake>
  );
}

function TimerRing({ frac, left }: { frac: number; left: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const danger = left <= 5;
  return (
    <motion.div
      className="relative ml-auto size-14 shrink-0"
      animate={danger ? { scale: [1, 1.12, 1] } : { scale: 1 }}
      transition={{ duration: 0.5, repeat: danger ? Number.POSITIVE_INFINITY : 0 }}
    >
      <svg viewBox="0 0 56 56" className="size-14 -rotate-90">
        <circle cx="28" cy="28" r={r} stroke="rgba(255,255,255,0.15)" strokeWidth="6" fill="none" />
        <circle
          cx="28"
          cy="28"
          r={r}
          stroke={danger ? '#ff5577' : '#ffe27a'}
          strokeWidth="6"
          fill="none"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-sm font-black tabular-nums">
        {Math.ceil(left)}
      </span>
    </motion.div>
  );
}

function Lifeline({
  label,
  hot,
  used,
  active,
  onClick,
}: {
  label: string;
  hot: string;
  used: boolean;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={used}
      title={`${label} (${hot})`}
      className={cx(
        'relative min-h-11 rounded-full border-2 px-3 text-sm font-black transition active:scale-95',
        active
          ? 'border-amber-200 bg-amber-300 text-slate-900 shadow-[0_0_16px_rgba(255,220,100,0.7)]'
          : used
            ? 'border-white/10 bg-white/5 text-white/30 line-through'
            : 'border-white/40 bg-white/10 hover:bg-white/20',
      )}
    >
      {label}
    </button>
  );
}
