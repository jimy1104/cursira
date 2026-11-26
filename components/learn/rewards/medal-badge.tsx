'use client';

import { motion } from 'framer-motion';
import type { Medal } from '@/lib/learn/types';

function MedalIcon({ icon, size }: { icon: string; size: number }) {
  if (icon.startsWith('/')) {
    return (
      <img
        src={icon}
        alt=""
        width={size}
        height={size}
        style={{ imageRendering: 'pixelated' }}
        draggable={false}
      />
    );
  }
  return (
    <span style={{ fontSize: size * 0.62, lineHeight: 1 }} aria-hidden>
      {icon}
    </span>
  );
}

/** Round medal with a ribbon. Pure visual; wrap in a button for interaction. */
export function MedalBadge({
  medal,
  size = 56,
  ribbon = true,
  glow = false,
}: {
  medal: Medal;
  size?: number;
  ribbon?: boolean;
  glow?: boolean;
}) {
  return (
    <motion.div
      className="relative flex flex-col items-center"
      style={{ width: size }}
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 400, damping: 18 }}
    >
      {ribbon && (
        <div
          className="absolute -top-1 flex gap-[2px]"
          style={{ height: size * 0.42 }}
          aria-hidden
        >
          <div
            className="w-[10px] bg-gradient-to-b from-sky-400 to-sky-600"
            style={{ clipPath: 'polygon(0 0,100% 0,100% 100%,50% 82%,0 100%)' }}
          />
          <div
            className="w-[10px] bg-gradient-to-b from-rose-400 to-rose-600"
            style={{ clipPath: 'polygon(0 0,100% 0,100% 100%,50% 82%,0 100%)' }}
          />
        </div>
      )}
      <div
        className={`relative mt-[30%] flex items-center justify-center rounded-full border-[3px] border-amber-200 bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-600 shadow-[inset_0_-4px_0_rgba(0,0,0,0.2),0_4px_10px_rgba(0,0,0,0.35)] ${
          glow ? 'ring-4 ring-cyan-300/80' : ''
        }`}
        style={{ width: size * 0.78, height: size * 0.78 }}
        title={medal.title}
      >
        <MedalIcon icon={medal.icon} size={size * 0.78} />
      </div>
    </motion.div>
  );
}
