'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { AVATAR_SLOTS } from '@/lib/learn/progress/catalog';
import type { Medal } from '@/lib/learn/types';
import { MedalBadge } from './medal-badge';

export const MEDAL_DRAG_TYPE = 'application/x-deep-dive-medal';

/**
 * Valko (pixel art) with medal slots pinned on him. Slots accept drops from
 * the shelf; tapping a pinned medal unequips it; when a medal is selected on
 * the shelf, tapping a slot pins it there.
 */
export function ValkoAvatar({
  equipped,
  armed,
  onDropMedal,
  onSlotTap,
  onUnequip,
  width = 220,
}: {
  equipped: Medal[];
  /** A shelf medal is selected: slots glow and accept taps. */
  armed: boolean;
  onDropMedal: (medalId: string, slotIndex: number) => void;
  onSlotTap: (slotIndex: number) => void;
  onUnequip: (medalId: string) => void;
  width?: number;
}) {
  const [hoverSlot, setHoverSlot] = useState<number | null>(null);
  const height = Math.round((width * 307) / 170);

  return (
    <div className="relative mx-auto select-none" style={{ width, height }}>
      <motion.img
        src="/learn/valko.png"
        alt="Valko, your diving buddy"
        width={width}
        height={height}
        draggable={false}
        className="pointer-events-none size-full drop-shadow-[0_10px_20px_rgba(0,0,0,0.45)]"
        style={{ imageRendering: 'pixelated' }}
        animate={{ y: [0, -6, 0] }}
        transition={{ duration: 3.2, repeat: Number.POSITIVE_INFINITY, ease: 'easeInOut' }}
      />

      {AVATAR_SLOTS.map((slot, index) => {
        const medal = equipped[index];
        const highlighted = hoverSlot === index || (armed && !medal);
        return (
          <div
            key={slot.id}
            role="group"
            aria-label={`Medal slot: ${slot.label}`}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes(MEDAL_DRAG_TYPE)) {
                e.preventDefault();
                setHoverSlot(index);
              }
            }}
            onDragLeave={() => setHoverSlot(null)}
            onDrop={(e) => {
              e.preventDefault();
              setHoverSlot(null);
              const id = e.dataTransfer.getData(MEDAL_DRAG_TYPE);
              if (id) onDropMedal(id, index);
            }}
          >
            <div
              role="group"
              draggable={Boolean(medal)}
              onDragStart={(e) => {
                if (!medal) return;
                e.dataTransfer.setData(MEDAL_DRAG_TYPE, medal.id);
                e.dataTransfer.effectAllowed = 'move';
              }}
            >
            <AnimatePresence mode="popLayout">
              {medal ? (
                <motion.button
                  key={medal.id}
                  type="button"
                  onClick={() => (armed ? onSlotTap(index) : onUnequip(medal.id))}
                  initial={{ scale: 0, rotate: -40 }}
                  animate={{ scale: 1, rotate: 0 }}
                  exit={{ scale: 0, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 16 }}
                  className="cursor-grab rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 active:cursor-grabbing"
                  aria-label={`${medal.title} pinned on ${slot.label}. Tap to unequip.`}
                  title={`${medal.title} — tap to unequip`}
                >
                  <MedalBadge medal={medal} size={46} ribbon={false} glow={hoverSlot === index} />
                </motion.button>
              ) : (
                <motion.button
                  key="empty"
                  type="button"
                  onClick={() => onSlotTap(index)}
                  className={`flex size-9 items-center justify-center rounded-full border-2 border-dashed text-xs font-bold transition ${
                    highlighted
                      ? 'scale-110 border-cyan-200 bg-cyan-300/30 text-cyan-50 shadow-[0_0_18px_rgba(103,232,249,0.8)]'
                      : 'border-white/40 bg-black/15 text-white/60'
                  }`}
                  aria-label={`Empty slot: ${slot.label}`}
                  title={slot.label}
                  animate={highlighted ? { scale: [1, 1.12, 1] } : { scale: 1 }}
                  transition={highlighted ? { duration: 1.2, repeat: Number.POSITIVE_INFINITY } : {}}
                >
                  +
                </motion.button>
              )}
            </AnimatePresence>
            </div>
          </div>
        );
      })}
    </div>
  );
}
