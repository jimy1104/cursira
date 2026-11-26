'use client';

import { motion } from 'framer-motion';
import { useMemo, useState } from 'react';
import { cx } from '@/components/learn/lesson/glass';
import { shuffleNotIdentity } from '@/components/learn/lesson/utils';
import type { GameProps } from './types';

type Side = 'left' | 'right';

/** Match pairs: tap a card on each side to connect them. */
export function MemoryMatch({ question, onAnswer }: GameProps<'match-pairs'>) {
  const pairs = question.pairs;
  const rightOrder = useMemo(
    () => shuffleNotIdentity(pairs.map((_, i) => i)),
    [question.id],
  );
  const [selected, setSelected] = useState<{ side: Side; idx: number } | null>(
    null,
  );
  const [matched, setMatched] = useState<Set<number>>(new Set());
  const [wrongFlash, setWrongFlash] = useState<{
    left: number;
    right: number;
  } | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [finished, setFinished] = useState(false);

  const tap = (side: Side, idx: number) => {
    if (finished || matched.has(idx)) return;
    if (!selected || selected.side === side) {
      setSelected({ side, idx });
      return;
    }
    const left = side === 'left' ? idx : selected.idx;
    const right = side === 'right' ? idx : selected.idx;
    setSelected(null);
    if (left === right) {
      const next = new Set(matched);
      next.add(left);
      setMatched(next);
      if (next.size === pairs.length) {
        setFinished(true);
        // Evaluated, not graded: a couple of slips still counts as mastered.
        onAnswer(mistakes <= Math.max(1, Math.floor(pairs.length / 2)));
      }
    } else {
      setMistakes((m) => m + 1);
      setWrongFlash({ left, right });
      setTimeout(() => setWrongFlash(null), 550);
    }
  };

  const card = (side: Side, idx: number, label: string) => {
    const isMatched = matched.has(idx);
    const isSelected = selected?.side === side && selected.idx === idx;
    const isWrong =
      wrongFlash !== null &&
      (side === 'left' ? wrongFlash.left : wrongFlash.right) === idx;
    return (
      <motion.button
        type="button"
        key={`${side}-${idx}`}
        layout
        onClick={() => tap(side, idx)}
        disabled={isMatched || finished}
        animate={
          isWrong
            ? { x: [0, -8, 8, -5, 5, 0] }
            : isMatched
              ? { scale: [1, 1.08, 1] }
              : { scale: isSelected ? 1.04 : 1 }
        }
        transition={{ duration: 0.4 }}
        whileTap={{ scale: 0.94 }}
        className={cx(
          'min-h-14 w-full rounded-2xl border px-3 py-3 text-sm font-medium shadow-md transition-colors sm:text-base',
          isMatched
            ? 'border-emerald-300/80 bg-emerald-400/25 text-emerald-50'
            : isWrong
              ? 'border-rose-300 bg-rose-400/25'
              : isSelected
                ? 'border-cyan-200 bg-cyan-400/30 ring-2 ring-cyan-200/60'
                : 'border-white/25 bg-white/10 hover:bg-white/20',
        )}
      >
        {label}
      </motion.button>
    );
  };

  return (
    <div>
      <p className="mb-1 text-lg font-semibold sm:text-xl">Connect the pairs</p>
      <p className="mb-4 text-sm text-white/65">
        Tap a card on the left, then its partner on the right.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-3">
          {pairs.map((p, i) => card('left', i, p.left))}
        </div>
        <div className="flex flex-col gap-3">
          {rightOrder.map((i) => card('right', i, pairs[i].right))}
        </div>
      </div>
      <p className="mt-3 text-xs text-white/60">
        {matched.size}/{pairs.length} connected
      </p>
    </div>
  );
}
