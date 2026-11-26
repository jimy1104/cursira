'use client';

import { motion, useAnimationControls, useReducedMotion } from 'framer-motion';
import { useEffect } from 'react';
import { onOcean } from '@/lib/learn/ocean-events';

/**
 * Valko (pixel art) as a scuba diver bobbing near the sea floor.
 * The goggles, snorkel and air bubbles are drawn in SVG/CSS on top of the
 * transparent sprite. Coordinates in the SVG use the sprite's native
 * 170×307 pixel grid so they line up at any size.
 */
export function ValkoDiver({ className }: { className?: string }) {
  const reduce = useReducedMotion();
  const react = useAnimationControls();

  useEffect(() => {
    return onOcean((event) => {
      if (reduce) return;
      if (event === 'correct') {
        react.start({
          y: [0, -70, -70, 0, -12, 0],
          rotate: [0, -20, 340, 360, 360, 360],
          scale: [1, 1.05, 1.05, 0.92, 1.03, 1],
          transition: {
            duration: 1.1,
            times: [0, 0.25, 0.6, 0.78, 0.9, 1],
            ease: 'easeOut',
          },
        });
      } else if (event === 'wrong') {
        react.start({
          x: [0, -8, 7, -5, 3, 0],
          rotate: [0, -4, 4, -2, 0, 0],
          transition: { duration: 0.6 },
        });
      } else if (event === 'complete') {
        react.start({
          y: [0, -110, -110, 0, -20, 0],
          rotate: [0, -20, 700, 720, 720, 720],
          scale: [1, 1.15, 1.15, 0.9, 1.05, 1],
          transition: {
            duration: 1.8,
            times: [0, 0.2, 0.65, 0.8, 0.9, 1],
            ease: 'easeOut',
          },
        });
      } else {
        react.start({ x: 0, y: 0, rotate: 0, scale: 1 });
      }
    });
  }, [react, reduce]);

  return (
    <div
      aria-hidden="true"
      className={`dd-diver pointer-events-none fixed z-[1] ${className ?? ''}`}
    >
      <motion.div
        animate={
          reduce
            ? undefined
            : {
                y: [0, -16, 0],
                x: [0, 10, 0],
                rotate: [-4, 3, -4],
              }
        }
        transition={{
          duration: 6,
          repeat: Number.POSITIVE_INFINITY,
          ease: 'easeInOut',
        }}
      >
        <motion.div
          animate={react}
          style={{ transformOrigin: '50% 60%' }}
          className="relative"
        >
          {/* Sprite: plain img to keep crisp nearest-neighbour pixels. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/learn/valko@3x.png"
            alt=""
            width={170}
            height={307}
            draggable={false}
            className="dd-pixelated block size-full select-none"
          />
          <svg
            viewBox="0 0 170 307"
            className="absolute inset-0 size-full overflow-visible"
            shapeRendering="crispEdges"
          >
            {/* Snorkel tube from the mouth, up behind the right ear */}
            <path
              d="M66 202 Q74 212 96 207 Q112 202 114 182 L118 110"
              fill="none"
              stroke="#11222f"
              strokeWidth="8"
              strokeLinecap="round"
              shapeRendering="geometricPrecision"
            />
            <path
              d="M66 202 Q74 212 96 207 Q112 202 114 182 L118 110"
              fill="none"
              stroke="#ff8a3d"
              strokeWidth="4.5"
              strokeLinecap="round"
              shapeRendering="geometricPrecision"
            />
            <rect
              x="111"
              y="100"
              width="14"
              height="10"
              rx="2"
              fill="#ffd166"
              stroke="#11222f"
              strokeWidth="2"
            />
            {/* Mask strap */}
            <path
              d="M30 176 L 44 172 M100 191 L132 196"
              stroke="#11222f"
              strokeWidth="6"
              strokeLinecap="round"
              shapeRendering="geometricPrecision"
            />
            {/* Goggles, tilted to follow the face */}
            <g transform="rotate(14 72 184)">
              <rect
                x="38"
                y="166"
                width="68"
                height="28"
                rx="9"
                fill="rgba(120, 225, 245, 0.28)"
                stroke="#11222f"
                strokeWidth="4"
                shapeRendering="geometricPrecision"
              />
              <rect
                x="41"
                y="169"
                width="62"
                height="22"
                rx="7"
                fill="none"
                stroke="#ff8a3d"
                strokeWidth="2.5"
                shapeRendering="geometricPrecision"
              />
              <line
                x1="72"
                y1="167"
                x2="72"
                y2="193"
                stroke="#11222f"
                strokeWidth="3"
              />
              {/* Glare */}
              <rect
                x="46"
                y="172"
                width="10"
                height="3"
                fill="rgba(255,255,255,0.85)"
              />
              <rect
                x="46"
                y="176"
                width="4"
                height="3"
                fill="rgba(255,255,255,0.6)"
              />
              <rect
                x="78"
                y="172"
                width="8"
                height="3"
                fill="rgba(255,255,255,0.7)"
              />
            </g>
          </svg>
          {/* Air bubbles rising from the snorkel */}
          <span className="dd-diver-bubbles">
            {Array.from({ length: 6 }, (_, i) => (
              <i
                // biome-ignore lint/suspicious/noArrayIndexKey: static decorative list
                key={i}
                style={
                  {
                    '--i': i,
                    '--d': `${2.4 + (i % 3) * 0.7}s`,
                    '--s': `${5 + ((i * 7) % 9)}px`,
                    '--x': `${(i % 2 ? 1 : -1) * (6 + i * 2)}px`,
                  } as React.CSSProperties
                }
              />
            ))}
          </span>
        </motion.div>
      </motion.div>
    </div>
  );
}
