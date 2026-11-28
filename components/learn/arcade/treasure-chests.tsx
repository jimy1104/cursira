'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useMemo, useState } from 'react';
import { cx } from '@/components/learn/lesson/glass';
import { seededRng, toChoiceRounds } from '@/lib/learn/games/adapters';
import { ChoicePanel } from './choice-panel';
import { DomShell, ScorePill, useKeys } from './dom-shell';
import { type PlayProps, useRounds } from './play';
import type { Summary } from './stage';
import { BoxArt } from './thumbs';

/* ------------------------------------------------------------------ */
/* Sunken Treasure: "open the box". Pick any chest; it creaks open,     */
/* spills its loot and reveals a question. Some chests hide surprises.  */
/* ------------------------------------------------------------------ */

type Loot = { label: string; mult: number; bonus: number };
const LOOT: Loot[] = [
  { label: '×1', mult: 1, bonus: 0 },
  { label: '×2 GOLD', mult: 2, bonus: 0 },
  { label: '+150 PEARLS', mult: 1, bonus: 150 },
  { label: '×3 CROWN', mult: 3, bonus: 0 },
];

export function TreasureChests(props: PlayProps) {
  const [summary, setSummary] = useState<Summary | null>(null);
  return (
    <DomShell
      title="Sunken Treasure"
      tagline="A shipwreck full of chests. Open one, answer its question, keep the loot. Some chests are cursed… with bonuses!"
      art={<BoxArt />}
      accent="from-amber-300 to-yellow-200"
      bg="bg-[radial-gradient(ellipse_at_bottom,#1b6b7a_0%,#0b3550_50%,#041a33_100%)]"
      help={[
        { keys: '1–9', touch: 'Tap', what: 'Open a chest' },
        { keys: '1–4', touch: 'Tap', what: 'Answer the question inside' },
      ]}
      summary={summary}
      onDone={props.onDone}
    >
      <Wreck {...props} onFinish={setSummary} />
    </DomShell>
  );
}

function Wreck(props: PlayProps & { onFinish: (s: Summary) => void }) {
  const { rounds, report, settle } = useRounds(props, (q, pool, rng) => toChoiceRounds(q, pool, rng));
  const loot = useMemo(() => {
    const rng = seededRng(props.seed + 3);
    return rounds.map(() => {
      const r = rng();
      return r < 0.55 ? LOOT[0] : r < 0.75 ? LOOT[1] : r < 0.92 ? LOOT[2] : LOOT[3];
    });
  }, [rounds, props.seed]);
  const [state, setState] = useState<Record<number, 'right' | 'wrong'>>({});
  const [open, setOpen] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [pop, setPop] = useState<{ i: number; text: string } | null>(null);

  const remaining = rounds.filter((_, i) => !(i in state)).length;

  const pick = (i: number) => {
    if (open !== null || i in state || !rounds[i]) return;
    setOpen(i);
  };

  useKeys((e) => {
    if (open !== null) return;
    const n = Number(e.key);
    if (n >= 1 && n <= 9) pick(n - 1);
  }, open === null);

  const onResult = (ok: boolean, _left: number) => {
    if (open === null) return;
    const r = rounds[open];
    report(r, ok);
    const l = loot[open];
    if (ok) {
      const pts = 100 * l.mult + l.bonus;
      setScore((s) => s + pts);
      setPop({ i: open, text: `+${pts}` });
    } else setPop({ i: open, text: '✗' });
    setState((s) => ({ ...s, [open]: ok ? 'right' : 'wrong' }));
  };

  const close = () => {
    setOpen(null);
    if (remaining <= 0) {
      const { correct, total } = settle();
      props.onFinish({ score, correct, total });
    }
  };

  const cols = rounds.length <= 4 ? 'grid-cols-2' : rounds.length <= 9 ? 'grid-cols-3' : 'grid-cols-4';

  return (
    <div className="relative flex min-h-[30rem] flex-col gap-3 p-3 sm:p-5">
      {/* Shipwreck silhouette */}
      <svg className="pointer-events-none absolute bottom-0 left-0 h-40 w-full opacity-30" viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden>
        <path d="M0 100 L40 60 L300 70 L360 40 L380 100z" fill="#052033" />
        <path d="M150 65 L160 0 L166 66z" fill="#052033" />
      </svg>
      <div className="relative z-10 flex items-center justify-between">
        <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-widest">
          {remaining} chest{remaining === 1 ? '' : 's'} left
        </span>
        <ScorePill score={score} />
      </div>
      <div className={cx('relative z-10 mx-auto grid w-full max-w-2xl flex-1 content-center gap-3 sm:gap-4', cols)}>
        {rounds.map((r, i) => {
          const st = state[i];
          return (
            <motion.button
              type="button"
              key={r.id}
              onClick={() => pick(i)}
              disabled={!!st}
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1, rotate: st ? 0 : [0, -1.5, 1.5, 0] }}
              transition={{ delay: i * 0.05, rotate: { duration: 2.5 + (i % 3) * 0.4, repeat: Number.POSITIVE_INFINITY } }}
              whileHover={st ? undefined : { scale: 1.07, y: -4 }}
              whileTap={st ? undefined : { scale: 0.92 }}
              className="relative aspect-[4/3] w-full"
              aria-label={`Chest ${i + 1}`}
            >
              <Chest n={i + 1} open={open === i || !!st} state={st} lootLabel={st === 'right' ? loot[i].label : undefined} />
              <AnimatePresence>
                {pop?.i === i && (
                  <motion.span
                    key={pop.text}
                    initial={{ y: 0, opacity: 1, scale: 0.6 }}
                    animate={{ y: -50, opacity: 0, scale: 1.4 }}
                    transition={{ duration: 1.2 }}
                    onAnimationComplete={() => setPop(null)}
                    className={cx('absolute left-1/2 top-0 -translate-x-1/2 text-2xl font-black drop-shadow', pop.text === '✗' ? 'text-rose-300' : 'text-amber-300')}
                  >
                    {pop.text}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          );
        })}
      </div>
      <AnimatePresence>
        {open !== null && rounds[open] && (
          <motion.div
            key="panel"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            style={{ pointerEvents: 'auto' }}
            className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-[2px]"
          >
            <ChoicePanel
              round={rounds[open]}
              badge={`Chest ${open + 1} · ${loot[open].label}`}
              seconds={25}
              onResult={onResult}
              onNext={close}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Chest({ n, open, state, lootLabel }: { n: number; open: boolean; state?: 'right' | 'wrong'; lootLabel?: string }) {
  return (
    <svg viewBox="0 0 120 90" className="h-full w-full drop-shadow-[0_8px_10px_rgba(0,0,0,0.4)]" aria-hidden>
      {open && state !== 'wrong' && <circle cx="60" cy="38" r="34" fill="rgba(255,225,120,0.35)" />}
      {/* base */}
      <rect x="14" y="40" width="92" height="44" rx="6" fill={state === 'wrong' ? '#5b4a3a' : '#a0522d'} stroke="#ffd84d" strokeWidth="3" />
      <rect x="14" y="54" width="92" height="6" fill="#ffd84d" opacity="0.8" />
      {/* loot */}
      {open && state !== 'wrong' && (
        <g>
          <circle cx="44" cy="40" r="7" fill="#ffd84d" />
          <circle cx="58" cy="36" r="7" fill="#ffe066" />
          <circle cx="72" cy="40" r="7" fill="#ffd84d" />
          <circle cx="64" cy="44" r="5" fill="#fff6e0" />
        </g>
      )}
      {/* lid */}
      <motion.g
        initial={false}
        animate={{ rotate: open ? -38 : 0 }}
        style={{ originX: '14px', originY: '40px' }}
        transition={{ type: 'spring', stiffness: 180, damping: 12 }}
      >
        <path d="M14 40 q46 -34 92 0z" fill={state === 'wrong' ? '#6b5a4a' : '#c0692e'} stroke="#ffd84d" strokeWidth="3" />
      </motion.g>
      {/* lock + number */}
      <rect x="50" y="48" width="20" height="18" rx="4" fill="#ffd84d" />
      <text x="60" y="62" fontSize="13" fontWeight="900" textAnchor="middle" fill="#05182e">
        {state === 'right' ? '✓' : state === 'wrong' ? '✗' : n}
      </text>
      {lootLabel && (
        <text x="60" y="80" fontSize="9" fontWeight="900" textAnchor="middle" fill="#fff6c2">
          {lootLabel}
        </text>
      )}
    </svg>
  );
}
