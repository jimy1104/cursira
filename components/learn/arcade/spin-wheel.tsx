'use client';

import { AnimatePresence, motion, useAnimation } from 'framer-motion';
import { useMemo, useRef, useState } from 'react';
import { seededRng, toChoiceRounds } from '@/lib/learn/games/adapters';
import { ChoicePanel } from './choice-panel';
import { DomShell, ScorePill, useKeys } from './dom-shell';
import { ANSWER_COLORS } from './engine';
import { type PlayProps, useRounds } from './play';
import { type Summary, usePrefersReducedMotion } from './stage';
import { WheelArt } from './thumbs';

/* ------------------------------------------------------------------ */
/* Captain's Wheel: spin the ship's wheel; it lands on a question and a */
/* multiplier. Answered slices go dark until the wheel is cleared.      */
/* ------------------------------------------------------------------ */

const MULTS = [1, 2, 1, 3, 1, 2];
const SPOKES = [0, 1, 2, 3, 4, 5, 6, 7];

export function SpinWheel(props: PlayProps) {
  const [summary, setSummary] = useState<Summary | null>(null);
  return (
    <DomShell
      title="Captain’s Wheel"
      tagline="Spin the wheel of fortune! It picks your question and your multiplier. Clear every slice to win."
      art={<WheelArt />}
      accent="from-pink-300 to-amber-300"
      bg="bg-[radial-gradient(circle_at_50%_40%,#1d5f8a_0%,#0b2f52_55%,#041a33_100%)]"
      help={[
        { keys: 'Space', touch: 'SPIN', what: 'Spin the wheel' },
        { keys: '1–4', touch: 'Tap', what: 'Answer the question it lands on' },
      ]}
      summary={summary}
      onDone={props.onDone}
    >
      <Wheel {...props} onFinish={setSummary} />
    </DomShell>
  );
}

function Wheel(props: PlayProps & { onFinish: (s: Summary) => void }) {
  const { rounds, report, settle } = useRounds(props, (q, pool, rng) => toChoiceRounds(q, pool, rng));
  const mults = useMemo(() => {
    const rng = seededRng(props.seed + 11);
    return rounds.map(() => MULTS[Math.floor(rng() * MULTS.length)]);
  }, [rounds, props.seed]);
  const [done, setDone] = useState<Record<number, boolean>>({});
  const [landed, setLanded] = useState<number | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [score, setScore] = useState(0);
  const angle = useRef(0);
  const controls = useAnimation();
  const reduced = usePrefersReducedMotion();
  const n = rounds.length;
  const seg = 360 / n;
  const left = rounds.map((_, i) => i).filter((i) => !(i in done));

  const spin = async () => {
    if (spinning || landed !== null || !left.length) return;
    setSpinning(true);
    const target = left[Math.floor(Math.random() * left.length)];
    // Pointer is at the top (−90°). Slice i is centred at i*seg + seg/2.
    const jitter = (Math.random() - 0.5) * seg * 0.6;
    const want = 360 - (target * seg + seg / 2) + jitter;
    const base = angle.current - (angle.current % 360);
    const final = base + 360 * (reduced ? 1 : 5) + want;
    angle.current = final;
    await controls.start({
      rotate: final,
      transition: { duration: reduced ? 0.4 : 3.2, ease: [0.12, 0.8, 0.2, 1] },
    });
    setSpinning(false);
    setLanded(target);
  };

  useKeys((e) => {
    if (e.code === 'Space' && landed === null) {
      e.preventDefault();
      void spin();
    }
  }, landed === null);

  const onResult = (ok: boolean, timeLeft: number) => {
    if (landed === null) return;
    report(rounds[landed], ok);
    if (ok) setScore((s) => s + Math.round((100 + timeLeft * 5) * mults[landed]));
    setDone((d) => ({ ...d, [landed]: ok }));
  };

  const close = () => {
    setLanded(null);
    if (Object.keys(done).length >= n) {
      const { correct, total } = settle();
      props.onFinish({ score, correct, total });
    }
  };

  const R = 140;
  return (
    <div className="relative flex min-h-[30rem] flex-col items-center gap-3 p-3 sm:p-5">
      <div className="flex w-full items-center justify-between">
        <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-widest">
          {left.length} slice{left.length === 1 ? '' : 's'} left
        </span>
        <ScorePill score={score} />
      </div>
      <div className="relative mt-2 aspect-square w-full max-w-[22rem]">
        {/* pointer */}
        <div className="absolute left-1/2 top-[-6px] z-10 -translate-x-1/2">
          <svg width="34" height="40" viewBox="0 0 34 40" aria-hidden>
            <path d="M17 40 L2 8 a16 16 0 0 1 30 0z" fill="#ffe27a" stroke="#05182e" strokeWidth="3" />
          </svg>
        </div>
        <motion.svg viewBox="-160 -160 320 320" className="h-full w-full drop-shadow-[0_10px_30px_rgba(0,0,0,0.5)]" animate={controls} initial={{ rotate: 0 }}>
          {/* handles (ship's wheel spokes) */}
          {SPOKES.map((i) => {
            const a = (i / 8) * Math.PI * 2;
            return (
              <g key={`spoke${i}`}>
                <line x1={Math.cos(a) * R} y1={Math.sin(a) * R} x2={Math.cos(a) * 158} y2={Math.sin(a) * 158} stroke="#8b5a2b" strokeWidth="12" strokeLinecap="round" />
                <circle cx={Math.cos(a) * 156} cy={Math.sin(a) * 156} r="7" fill="#a0522d" />
              </g>
            );
          })}
          <circle r={R + 6} fill="#8b5a2b" />
          {rounds.map((r, i) => {
            const a0 = ((i * seg - 90) * Math.PI) / 180;
            const a1 = (((i + 1) * seg - 90) * Math.PI) / 180;
            const mid = (((i + 0.5) * seg - 90) * Math.PI) / 180;
            const large = seg > 180 ? 1 : 0;
            const isDone = i in done;
            const path =
              n === 1
                ? `M0 ${-R} A${R} ${R} 0 1 1 -0.01 ${-R}z`
                : `M0 0 L${Math.cos(a0) * R} ${Math.sin(a0) * R} A${R} ${R} 0 ${large} 1 ${Math.cos(a1) * R} ${Math.sin(a1) * R}z`;
            return (
              <g key={r.id}>
                <path d={path} fill={isDone ? (done[i] ? '#2f6b55' : '#5b3a4a') : ANSWER_COLORS[i % ANSWER_COLORS.length]} stroke="#fff6e0" strokeWidth="3" />
                <g transform={`translate(${Math.cos(mid) * R * 0.66} ${Math.sin(mid) * R * 0.66}) rotate(${(i + 0.5) * seg})`}>
                  <text textAnchor="middle" fontSize={n > 8 ? 16 : 22} fontWeight="900" fill="#05182e" dy="0">
                    {isDone ? (done[i] ? '✓' : '✗') : i + 1}
                  </text>
                  {!isDone && (
                    <text textAnchor="middle" fontSize="11" fontWeight="900" fill="#05182e" dy="16">
                      ×{mults[i]}
                    </text>
                  )}
                </g>
              </g>
            );
          })}
          <circle r="26" fill="#fff6e0" stroke="#8b5a2b" strokeWidth="6" />
          <circle r="8" fill="#8b5a2b" />
        </motion.svg>
      </div>
      <motion.button
        type="button"
        onClick={() => void spin()}
        disabled={spinning || landed !== null || !left.length}
        whileTap={{ scale: 0.9 }}
        animate={spinning ? {} : { scale: [1, 1.05, 1] }}
        transition={{ repeat: Number.POSITIVE_INFINITY, duration: 1.2 }}
        className="min-h-14 rounded-full bg-gradient-to-r from-pink-400 to-amber-300 px-10 text-xl font-black text-slate-950 shadow-lg disabled:opacity-50"
      >
        {spinning ? 'Spinning…' : 'SPIN!'}
      </motion.button>
      <AnimatePresence>
        {landed !== null && rounds[landed] && (
          <motion.div
            key="panel"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            style={{ pointerEvents: 'auto' }}
            className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/50 p-3"
          >
            <ChoicePanel round={rounds[landed]} badge={`Slice ${landed + 1} · ×${mults[landed]}`} seconds={20} onResult={onResult} onNext={close} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
