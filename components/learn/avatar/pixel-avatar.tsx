'use client';

import { motion, useAnimationControls } from 'framer-motion';
import { memo, useEffect, useMemo, useState } from 'react';
import { diffRuns, type Run, toRuns } from '@/lib/learn/avatar/pixels';
import {
  GRID_H,
  GRID_W,
  renderLook,
  VIEWBOX_FULL,
  VIEWBOX_HEAD,
} from '@/lib/learn/avatar/render';
import type { AvatarLook } from '@/lib/learn/types';
import './avatar.css';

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

const cache = new Map<string, { base: Run[]; blink: Run[]; happy: Run[] }>();
function layers(look: AvatarLook) {
  const key = JSON.stringify(look);
  let hit = cache.get(key);
  if (!hit) {
    const open = renderLook(look, 'open');
    hit = {
      base: toRuns(open.px),
      blink: diffRuns(open.px, renderLook(look, 'closed').px),
      happy: diffRuns(open.px, renderLook(look, 'happy').px),
    };
    if (cache.size > 400) cache.clear();
    cache.set(key, hit);
  }
  return hit;
}

export interface PixelAvatarProps {
  look: AvatarLook;
  /** Rendered width in CSS px (height follows the grid ratio). */
  size?: number;
  /** Idle bob + blink. */
  animate?: boolean;
  /** 'head' crops to the face – used by thumbnails and the top bar. */
  crop?: 'full' | 'head';
  /** Change this value to trigger a happy jump (e.g. a counter). */
  jumpKey?: number | string;
  /** Soft floor shadow under the feet. */
  shadow?: boolean;
  className?: string;
  title?: string;
}

/** Pixel-art chibi drawn from layered SVG rects – crisp at any size. */
export const PixelAvatar = memo(function PixelAvatar({
  look,
  size = 160,
  animate = true,
  crop = 'full',
  jumpKey,
  shadow = false,
  className,
  title,
}: PixelAvatarProps) {
  const { base, blink, happy } = useMemo(() => layers(look), [look]);
  const controls = useAnimationControls();
  const [isHappy, setHappy] = useState(false);
  const head = crop === 'head';
  const [vx, vy, vw, vh] = (head ? VIEWBOX_HEAD : VIEWBOX_FULL)
    .split(' ')
    .map(Number);
  const height = Math.round((size * vh) / vw);
  // de-sync blinking between several avatars on one page
  const delay = useMemo(
    () => `${-((look.hairColor.charCodeAt(3) * 37) % 40) / 10}s`,
    [look.hairColor],
  );

  useEffect(() => {
    if (jumpKey === undefined || jumpKey === 0) return;
    setHappy(true);
    void controls
      .start({
        y: [0, 4, -size * 0.16, 0, -size * 0.05, 0],
        scaleY: [1, 0.88, 1.08, 0.94, 1.02, 1],
        scaleX: [1, 1.1, 0.95, 1.05, 1, 1],
        transition: { duration: 0.75, ease: 'easeOut' },
      })
      .then(() => setTimeout(() => setHappy(false), 350));
  }, [jumpKey, controls, size]);

  return (
    <motion.div
      animate={controls}
      style={{ width: size, height, transformOrigin: '50% 100%' }}
      className={`relative shrink-0 ${isHappy ? 'pa-is-happy' : ''} ${className ?? ''}`}
    >
      {shadow && !head && (
        <div
          aria-hidden
          className="absolute left-1/2 -translate-x-1/2 rounded-[50%] bg-black/25 blur-[2px]"
          style={{
            width: size * 0.6,
            height: size * 0.08,
            bottom: -size * 0.02,
          }}
        />
      )}
      <svg
        viewBox={`${vx} ${vy} ${vw} ${vh}`}
        width={size}
        height={height}
        shapeRendering="crispEdges"
        className="pa-svg relative"
        style={{ overflow: head ? 'hidden' : 'visible' }}
        role="img"
        aria-label={title ?? 'Pixel character'}
      >
        <g
          className={animate ? 'pa-bob' : undefined}
          style={{ animationDelay: delay }}
        >
          <Rects runs={base} />
          <g
            className={animate ? 'pa-blink' : undefined}
            style={{ opacity: animate ? undefined : 0, animationDelay: delay }}
          >
            <Rects runs={blink} />
          </g>
          <g className="pa-happy-eyes">
            <Rects runs={happy} />
          </g>
        </g>
      </svg>
    </motion.div>
  );
});

export const AVATAR_ASPECT = GRID_H / GRID_W;
