'use client';

import { motion } from 'framer-motion';
import { useState } from 'react';
import type { Medal } from '@/lib/learn/types';
import { MedalBadge } from './medal-badge';
import { glass } from './styles';
import { MEDAL_DRAG_TYPE } from './valko-avatar';

/** All earned medals. Drag onto Valko, or tap to select then tap a slot. */
export function MedalShelf({
  medals,
  equippedIds,
  selectedId,
  onSelect,
  onDropBack,
}: {
  medals: Medal[];
  equippedIds: string[];
  selectedId: string | null;
  onSelect: (medalId: string) => void;
  /** A medal dragged off Valko onto the shelf = unequip. */
  onDropBack: (medalId: string) => void;
}) {
  const [over, setOver] = useState(false);

  return (
    <section
      className={`${glass} p-5 transition ${over ? 'ring-2 ring-cyan-200/70' : ''}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(MEDAL_DRAG_TYPE)) {
          e.preventDefault();
          setOver(true);
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const id = e.dataTransfer.getData(MEDAL_DRAG_TYPE);
        if (id && equippedIds.includes(id)) onDropBack(id);
      }}
      aria-label="Medal shelf"
    >
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold tracking-tight">Medal shelf</h2>
        <span className="text-xs text-white/70">
          {medals.length} earned · drag or tap to pin on your buddy
        </span>
      </div>

      {medals.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-white/25 p-6 text-center text-sm text-white/75">
          Finish your first skill to earn a medal. Every skill = one medal.
        </p>
      ) : (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
          {medals.map((medal) => {
            const isEquipped = equippedIds.includes(medal.id);
            const isSelected = selectedId === medal.id;
            return (
              <li key={medal.id}>
                <div
                  role="group"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(MEDAL_DRAG_TYPE, medal.id);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                >
                  <motion.button
                    type="button"
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.92 }}
                    onClick={() => onSelect(medal.id)}
                    className={`flex w-full cursor-grab flex-col items-center gap-1 rounded-2xl p-2 text-center transition active:cursor-grabbing ${
                      isSelected
                        ? 'bg-cyan-300/25 ring-2 ring-cyan-200'
                        : 'hover:bg-white/10'
                    }`}
                    aria-pressed={isEquipped}
                    title={isEquipped ? 'Pinned on your buddy — tap to unequip' : 'Tap to pin on your buddy'}
                  >
                    <MedalBadge medal={medal} size={54} glow={isSelected} />
                    <span className="line-clamp-2 text-[11px] font-semibold leading-tight">
                      {medal.title}
                    </span>
                    <span
                      className={`rounded-full px-2 py-[1px] text-[10px] font-bold uppercase tracking-wide ${
                        isEquipped ? 'bg-emerald-400/30 text-emerald-50' : 'bg-white/10 text-white/60'
                      }`}
                    >
                      {isEquipped ? 'Equipped' : 'On shelf'}
                    </span>
                  </motion.button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
