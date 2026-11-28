'use client';

import { motion, useAnimationControls, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { onOcean } from '@/lib/learn/ocean-events';

/**
 * Valko — the chibi cat-eared boy — floating near the sea floor with a trail
 * of air bubbles. Cute pose normally; the sad pose for a moment after a
 * wrong answer.
 */
export function ValkoDiver({ className }: { className?: string }) {
  const reduce = useReducedMotion();
  const react = useAnimationControls();
  const [sad, setSad] = useState(false);

  useEffect(() => {
    if (!sad) return;
    const t = window.setTimeout(() => setSad(false), 1800);
    return () => window.clearTimeout(t);
  }, [sad]);

  useEffect(() => {
    return onOcean((event) => {
      if (event === 'wrong') setSad(true);
      if (event === 'correct' || event === 'complete') setSad(false);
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
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={sad ? '/learn/valko-sad.png' : '/learn/valko-cute.png'}
            alt=""
            width={sad ? 600 : 475}
            height={sad ? 354 : 568}
            draggable={false}
            className="block size-full select-none object-contain object-bottom drop-shadow-[0_6px_10px_rgba(0,20,40,0.45)]"
          />
          {/* Air bubbles rising from Valko */}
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
