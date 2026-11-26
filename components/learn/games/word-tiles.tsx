'use client';

import { motion } from 'framer-motion';
import { useMemo, useRef, useState } from 'react';
import { cx, PrimaryButton } from '@/components/learn/lesson/glass';
import { isCloseEnough, normalize, shuffle } from '@/components/learn/lesson/utils';
import type { GameProps } from './types';

const BLANK = /_{2,}/;

/** Fill-in-the-blank: drag (or tap) a word tile into the gap. */
export function WordTiles({
  question,
  onAnswer,
  compact,
  distractors = [],
}: GameProps<'fill-blank'> & { distractors?: string[] }) {
  const [placed, setPlaced] = useState<string | null>(null);
  const [done, setDone] = useState<boolean | null>(null);
  const [hovering, setHovering] = useState(false);
  const blankRef = useRef<HTMLSpanElement>(null);

  const tiles = useMemo(() => {
    const answerNorm = normalize(question.answer);
    const pool = shuffle(
      distractors.filter((w) => {
        const n = normalize(w);
        return n && n !== answerNorm && !isCloseEnough(w, question.answer);
      }),
    );
    const fallback = ['always', 'never', 'slowly', 'gently', 'quickly'].filter(
      (w) => normalize(w) !== answerNorm,
    );
    const picks = Array.from(new Set([...pool, ...fallback])).slice(0, 3);
    return shuffle([question.answer, ...picks]);
  }, [question.id]);

  const [before, after = ''] = question.sentence.split(BLANK);
  const hasBlank = BLANK.test(question.sentence);
  const locked = done !== null;

  const overBlank = (x: number, y: number) => {
    const rect = blankRef.current?.getBoundingClientRect();
    if (!rect) return false;
    const pad = 24;
    return (
      x >= rect.left - pad &&
      x <= rect.right + pad &&
      y >= rect.top - pad &&
      y <= rect.bottom + pad
    );
  };

  const check = () => {
    if (!placed || locked) return;
    const ok = isCloseEnough(placed, question.answer);
    setDone(ok);
    onAnswer(ok);
  };

  return (
    <div>
      <p
        className={cx(
          'mb-5 font-semibold leading-relaxed',
          compact ? 'text-base' : 'text-lg sm:text-xl',
        )}
      >
        {before}
        <motion.span
          ref={blankRef}
          onClick={() => !locked && setPlaced(null)}
          animate={
            hovering
              ? { scale: 1.08 }
              : done === false
                ? { x: [0, -6, 6, -4, 4, 0] }
                : { scale: 1 }
          }
          className={cx(
            'mx-1 inline-flex min-w-24 items-center justify-center rounded-xl border-2 border-dashed px-3 py-0.5 align-middle transition-colors',
            placed
              ? done === true
                ? 'border-emerald-300 bg-emerald-400/30'
                : done === false
                  ? 'border-rose-300 bg-rose-400/25'
                  : 'border-cyan-300 bg-cyan-400/25'
              : hovering
                ? 'border-cyan-200 bg-white/20'
                : 'border-white/40 bg-white/5',
          )}
          role={placed && !locked ? 'button' : undefined}
          aria-label={placed ? `Remove ${placed}` : 'Blank'}
        >
          {placed ?? ' '}
        </motion.span>
        {after}
        {!hasBlank && ' ___'}
      </p>

      <div className="flex flex-wrap gap-3">
        {tiles.map((word) => {
          const used = placed === word;
          return (
            <motion.button
              type="button"
              key={`${question.id}-${word}`}
              drag={!locked && !used}
              dragSnapToOrigin
              dragElastic={0.6}
              whileDrag={{ scale: 1.12, zIndex: 20, rotate: -3 }}
              onDrag={(_, info) =>
                setHovering(
                  overBlank(
                    info.point.x - window.scrollX,
                    info.point.y - window.scrollY,
                  ),
                )
              }
              onDragEnd={(_, info) => {
                setHovering(false);
                if (
                  overBlank(
                    info.point.x - window.scrollX,
                    info.point.y - window.scrollY,
                  )
                ) {
                  setPlaced(word);
                }
              }}
              onTap={() => !locked && setPlaced(used ? null : word)}
              disabled={locked}
              animate={{ opacity: used ? 0.3 : 1, y: 0 }}
              initial={{ opacity: 0, y: 12 }}
              className={cx(
                'touch-none select-none rounded-2xl border border-white/30 bg-white/15 px-4 py-2.5 text-base font-semibold shadow-md backdrop-blur',
                !locked && 'cursor-grab active:cursor-grabbing',
              )}
            >
              {word}
            </motion.button>
          );
        })}
      </div>

      <div className="mt-5 flex items-center gap-3">
        <PrimaryButton onClick={check} disabled={!placed || locked}>
          Check
        </PrimaryButton>
        {!placed && !locked && (
          <span className="text-sm text-white/60">
            Drag a tile into the gap, or tap it.
          </span>
        )}
      </div>
    </div>
  );
}
