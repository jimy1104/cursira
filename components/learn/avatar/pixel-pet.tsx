'use client';

import { AnimatePresence, motion, useAnimationControls } from 'framer-motion';
import { memo, useEffect, useMemo, useState } from 'react';
import { diffRuns, type Run, toRuns } from '@/lib/learn/avatar/pixels';
import { PET_SPRITES, renderPet } from '@/lib/learn/avatar/pets';
import './avatar.css';
import { onReward } from './use-learner';

function Rects({ runs }: { runs: Run[] }) {
  return (
    <>
      {runs.map((r) => (
        <rect
          key={`${r.x}-${r.y}`}
          x={r.x}
          y={r.y}
          width={r.w}
          height={1}
          fill={r.c}
        />
      ))}
    </>
  );
}

const cache = new Map<
  string,
  { w: number; h: number; a: Run[]; b: Run[]; blink: Run[] }
>();
function petLayers(pet: string) {
  let hit = cache.get(pet);
  if (!hit) {
    const a = renderPet(pet, 0);
    const b = renderPet(pet, 1);
    const closed = renderPet(pet, 0, true);
    if (!a || !b || !closed) return null;
    hit = {
      w: a.w,
      h: a.h,
      a: toRuns(a.px, a.w, a.h),
      b: toRuns(b.px, b.w, b.h),
      blink: diffRuns(a.px, closed.px, a.w, a.h),
    };
    cache.set(pet, hit);
  }
  return hit;
}

/** Heart pixels as [x, y] cells. */
const HEART: [number, number][] = ['.r.r.', 'rrrrr', '.rrr.', '..r..'].flatMap(
  (row, y) =>
    Array.from(row).flatMap((ch, x) =>
      ch === 'r' ? [[x, y] as [number, number]] : [],
    ),
);

function PixelHeart({ size }: { size: number }) {
  return (
    <svg
      viewBox="0 0 5 4"
      width={size}
      height={(size * 4) / 5}
      shapeRendering="crispEdges"
      aria-hidden
    >
      {HEART.map(([x, y]) => (
        <rect
          key={`h${x}.${y}`}
          x={x}
          y={y}
          width={1}
          height={1}
          fill={x === 1 && y === 1 ? '#ffc2d6' : '#ff4f7a'}
        />
      ))}
    </svg>
  );
}

export interface PixelPetProps {
  pet: string;
  /** Rendered width in CSS px. */
  size?: number;
  /** Idle wiggle + blink + bob. */
  animate?: boolean;
  /** Change to trigger a happy hop (e.g. a counter). */
  jumpKey?: number | string;
  /** Hop with hearts whenever the learner earns coins/XP. */
  react?: boolean;
  className?: string;
  title?: string;
}

/** A companion pet in crisp pixels: two-frame wiggle, blink, happy hops. */
export const PixelPet = memo(function PixelPet({
  pet,
  size = 56,
  animate = true,
  jumpKey,
  react = true,
  className,
  title,
}: PixelPetProps) {
  const layers = useMemo(() => petLayers(pet), [pet]);
  const controls = useAnimationControls();
  const [hearts, setHearts] = useState(0);
  const [cheer, setCheer] = useState(0);
  const idle = PET_SPRITES[pet]?.idle ?? 'bob';
  const delay = useMemo(
    () => `${-((pet.charCodeAt(0) * 53) % 30) / 10}s`,
    [pet],
  );

  useEffect(() => {
    if (!react) return;
    return onReward((g) => {
      if (g.coins > 0 || g.xp > 0) setCheer((c) => c + 1);
    });
  }, [react]);

  useEffect(() => {
    if ((jumpKey === undefined || jumpKey === 0) && cheer === 0) return;
    setHearts((h) => h + 1);
    void controls.start({
      y: [0, 2, -size * 0.32, 0, -size * 0.1, 0],
      scaleY: [1, 0.85, 1.1, 0.92, 1.03, 1],
      scaleX: [1, 1.12, 0.94, 1.06, 1, 1],
      rotate: [0, 0, -8, 8, 0, 0],
      transition: { duration: 0.8, ease: 'easeOut' },
    });
  }, [jumpKey, cheer, controls, size]);

  if (!layers) return null;
  const height = Math.round((size * layers.h) / layers.w);

  return (
    <motion.div
      animate={controls}
      style={{ width: size, height, transformOrigin: '50% 100%' }}
      className={`relative shrink-0 ${className ?? ''}`}
    >
      <svg
        viewBox={`0 0 ${layers.w} ${layers.h}`}
        width={size}
        height={height}
        shapeRendering="crispEdges"
        className="pa-svg relative"
        style={{ overflow: 'visible' }}
        role="img"
        aria-label={title ?? 'Pet'}
      >
        <g
          className={animate ? `pp-idle-${idle}` : undefined}
          style={{ animationDelay: delay }}
        >
          <g
            className={animate ? 'pp-frame-a' : undefined}
            style={{ animationDelay: delay }}
          >
            <Rects runs={layers.a} />
          </g>
          {animate && (
            <g className="pp-frame-b" style={{ animationDelay: delay }}>
              <Rects runs={layers.b} />
            </g>
          )}
          {animate && (
            <g className="pp-blink" style={{ animationDelay: delay }}>
              <Rects runs={layers.blink} />
            </g>
          )}
        </g>
      </svg>
      <AnimatePresence>
        {hearts > 0 && (
          <motion.div
            key={hearts}
            className="pointer-events-none absolute inset-x-0 top-0 flex justify-center"
            initial={{ opacity: 1 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 1.4, delay: 0.3 }}
          >
            {[-1, 0, 1].map((i) => (
              <motion.span
                key={i}
                className="absolute"
                initial={{ y: 0, x: 0, scale: 0.4 }}
                animate={{ y: -size * 0.55, x: i * size * 0.3, scale: 1 }}
                transition={{ duration: 1, ease: 'easeOut', delay: Math.abs(i) * 0.1 }}
              >
                <PixelHeart size={Math.max(8, Math.round(size * 0.2))} />
              </motion.span>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
});
