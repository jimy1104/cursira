'use client';

import { Reorder, useDragControls } from 'framer-motion';
import { useState } from 'react';
import { cx, PrimaryButton } from '@/components/learn/lesson/glass';
import { shuffleNotIdentity } from '@/components/learn/lesson/utils';
import type { GameProps } from './types';

function StepItem({
  value,
  label,
  position,
  total,
  locked,
  status,
  onMove,
}: {
  value: number;
  label: string;
  position: number;
  total: number;
  locked: boolean;
  status: 'idle' | 'right' | 'wrong';
  onMove: (dir: -1 | 1) => void;
}) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={value}
      dragListener={false}
      dragControls={controls}
      drag={locked ? false : 'y'}
      whileDrag={{ scale: 1.04, zIndex: 10 }}
      className={cx(
        'flex select-none items-center gap-3 rounded-2xl border px-3 py-2.5 shadow-md backdrop-blur',
        status === 'right'
          ? 'border-emerald-300/80 bg-emerald-400/20'
          : status === 'wrong'
            ? 'border-rose-300/80 bg-rose-400/20'
            : 'border-white/25 bg-white/10',
      )}
    >
      <span
        // Pointer events start the drag, so it works with mouse, pen and touch.
        onPointerDown={(e) => !locked && controls.start(e)}
        className={cx(
          'flex size-9 shrink-0 touch-none items-center justify-center rounded-xl bg-white/15 text-white/80',
          !locked && 'cursor-grab active:cursor-grabbing',
        )}
        aria-hidden
      >
        <svg viewBox="0 0 20 20" className="size-5" fill="currentColor">
          <circle cx="7" cy="5" r="1.5" />
          <circle cx="13" cy="5" r="1.5" />
          <circle cx="7" cy="10" r="1.5" />
          <circle cx="13" cy="10" r="1.5" />
          <circle cx="7" cy="15" r="1.5" />
          <circle cx="13" cy="15" r="1.5" />
        </svg>
      </span>
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-cyan-300/25 text-sm font-bold">
        {position + 1}
      </span>
      <span className="flex-1 text-sm font-medium sm:text-base">{label}</span>
      {!locked && (
        <span className="flex flex-col">
          <button
            type="button"
            aria-label={`Move "${label}" up`}
            disabled={position === 0}
            onClick={() => onMove(-1)}
            className="px-1.5 text-white/70 hover:text-white disabled:opacity-25"
          >
            ▲
          </button>
          <button
            type="button"
            aria-label={`Move "${label}" down`}
            disabled={position === total - 1}
            onClick={() => onMove(1)}
            className="px-1.5 text-white/70 hover:text-white disabled:opacity-25"
          >
            ▼
          </button>
        </span>
      )}
    </Reorder.Item>
  );
}

/** Order steps: drag cards (by the handle) into the right sequence. */
export function OrderSteps({ question, onAnswer }: GameProps<'order-steps'>) {
  const [order, setOrder] = useState(() =>
    shuffleNotIdentity(question.steps.map((_, i) => i)),
  );
  const [result, setResult] = useState<boolean | null>(null);
  const locked = result !== null;

  const move = (pos: number, dir: -1 | 1) => {
    const next = [...order];
    const target = pos + dir;
    if (target < 0 || target >= next.length) return;
    [next[pos], next[target]] = [next[target], next[pos]];
    setOrder(next);
  };

  const check = () => {
    if (locked) return;
    const ok = order.every((v, i) => v === i);
    setResult(ok);
    onAnswer(ok);
  };

  return (
    <div>
      <p className="mb-1 text-lg font-semibold sm:text-xl">{question.prompt}</p>
      <p className="mb-4 text-sm text-white/65">
        Drag by the handle (or use the arrows) to reorder.
      </p>
      <Reorder.Group
        axis="y"
        values={order}
        onReorder={locked ? () => {} : setOrder}
        className="flex flex-col gap-2.5"
      >
        {order.map((value, pos) => (
          <StepItem
            key={value}
            value={value}
            label={question.steps[value]}
            position={pos}
            total={order.length}
            locked={locked}
            status={locked ? (value === pos ? 'right' : 'wrong') : 'idle'}
            onMove={(dir) => move(pos, dir)}
          />
        ))}
      </Reorder.Group>
      <div className="mt-5">
        <PrimaryButton onClick={check} disabled={locked}>
          Lock in order
        </PrimaryButton>
      </div>
    </div>
  );
}
