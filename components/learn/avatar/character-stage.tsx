'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { MedalBadge } from '@/components/learn/rewards/medal-badge';
import { MEDAL_DRAG_TYPE } from '@/components/learn/rewards/valko-avatar';
import type { AvatarLook, Medal, RoomStyle } from '@/lib/learn/types';
import { GRID_H, GRID_W } from '@/lib/learn/avatar/render';
import { PixelAvatar } from './pixel-avatar';
import { PixelPet } from './pixel-pet';
import { RoomBackdrop } from './room-backdrop';

/** Medal pins on the pixel character, in % of the character box. */
export const CHARACTER_SLOTS = [
  { id: 'chest', label: 'Chest', x: 50, y: 70 },
  { id: 'shoulder-l', label: 'Left shoulder', x: 22, y: 64 },
  { id: 'shoulder-r', label: 'Right shoulder', x: 78, y: 64 },
  { id: 'head', label: 'Head', x: 84, y: 18 },
  { id: 'belt', label: 'Belt', x: 50, y: 84 },
];

export interface StagePet {
  key: string;
  name: string;
  /** When set, the name tag is editable (tap → type → Enter). */
  onRename?: (name: string) => void;
}

/** The companion next to the character, with its (editable) name tag. */
function StagePetView({
  pet,
  size,
  jumpKey,
}: {
  pet: StagePet;
  size: number;
  jumpKey?: number;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const petSize = Math.round(size * 0.42);
  const showName = size >= 100;
  const commit = () => {
    const name = draft?.trim();
    if (name && name !== pet.name) pet.onRename?.(name);
    setDraft(null);
  };
  return (
    <div
      className="absolute bottom-0 z-[5] flex flex-col items-center gap-1"
      style={{ left: -petSize * 0.95 }}
    >
      {showName &&
        (draft === null ? (
          <button
            type="button"
            disabled={!pet.onRename}
            onClick={() => setDraft(pet.name)}
            className="max-w-[110px] truncate rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-black text-[#1b2235] shadow backdrop-blur disabled:cursor-default"
            title={pet.onRename ? 'Rename your pet' : pet.name}
            aria-label={
              pet.onRename ? `Pet name: ${pet.name}. Tap to rename.` : pet.name
            }
          >
            {pet.name}
            {pet.onRename && <span className="ml-1 opacity-50">✏️</span>}
          </button>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              commit();
            }}
          >
            <input
              autoFocus
              value={draft}
              maxLength={16}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => e.key === 'Escape' && setDraft(null)}
              aria-label="Pet name"
              className="w-24 rounded-full bg-white px-2 py-0.5 text-[11px] font-black text-[#1b2235] shadow outline-none ring-2 ring-[#4f8cff]"
            />
          </form>
        ))}
      <PixelPet pet={pet.key} size={petSize} jumpKey={jumpKey} title={pet.name} />
    </div>
  );
}

export interface MedalSlotsProps {
  equipped: Medal[];
  armed: boolean;
  showEmpty: boolean;
  onDropMedal: (medalId: string, slotIndex: number) => void;
  onSlotTap: (slotIndex: number) => void;
  onUnequip: (medalId: string) => void;
}

/**
 * The learner's corner: their room background with the character standing
 * in it, medals pinned on (drag & drop or tap, like before with Valko).
 */
export function CharacterStage({
  look,
  room,
  size,
  jumpKey,
  medals,
  pet,
  onCharacterTap,
  children,
  className,
}: {
  look: AvatarLook;
  room: RoomStyle;
  size: number;
  jumpKey?: number;
  medals?: MedalSlotsProps;
  pet?: StagePet | null;
  onCharacterTap?: () => void;
  children?: React.ReactNode;
  className?: string;
}) {
  const [hoverSlot, setHoverSlot] = useState<number | null>(null);
  const height = Math.round((size * GRID_H) / GRID_W);

  return (
    <div className={`relative isolate overflow-hidden ${className ?? ''}`}>
      <RoomBackdrop room={room} />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_75%,transparent_40%,rgba(0,0,0,0.25))]" />
      <div className="relative flex h-full items-end justify-center pb-[6%]">
        <div
          className="relative"
          style={{ width: size, height, marginLeft: pet ? size * 0.3 : 0 }}
        >
          {pet && <StagePetView pet={pet} size={size} jumpKey={jumpKey} />}
          {onCharacterTap ? (
            <button
              type="button"
              onClick={onCharacterTap}
              className="absolute inset-0 cursor-pointer rounded-3xl focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              aria-label="Poke your buddy"
            >
              <PixelAvatar look={look} size={size} jumpKey={jumpKey} shadow />
            </button>
          ) : (
            <div className="absolute inset-0">
              <PixelAvatar look={look} size={size} jumpKey={jumpKey} shadow />
            </div>
          )}
          {medals &&
            CHARACTER_SLOTS.map((slot, index) => {
              const medal = medals.equipped[index];
              if (!medal && !medals.showEmpty) return null;
              const highlighted =
                hoverSlot === index || (medals.armed && !medal);
              return (
                <div
                  key={slot.id}
                  role="group"
                  aria-label={`Medal slot: ${slot.label}`}
                  className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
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
                    if (id) medals.onDropMedal(id, index);
                  }}
                >
                  <AnimatePresence mode="popLayout">
                    {medal ? (
                      <motion.button
                        key={medal.id}
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          const ev = e as unknown as React.DragEvent;
                          ev.dataTransfer.setData(MEDAL_DRAG_TYPE, medal.id);
                        }}
                        onClick={() =>
                          medals.armed
                            ? medals.onSlotTap(index)
                            : medals.onUnequip(medal.id)
                        }
                        initial={{ scale: 0, rotate: -40 }}
                        animate={{ scale: 1, rotate: 0 }}
                        exit={{ scale: 0, opacity: 0 }}
                        transition={{
                          type: 'spring',
                          stiffness: 500,
                          damping: 16,
                        }}
                        className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
                        aria-label={`${medal.title} pinned on ${slot.label}. Tap to unequip.`}
                        title={`${medal.title} — tap to unequip`}
                      >
                        <MedalBadge
                          medal={medal}
                          size={Math.round(size * 0.2)}
                          ribbon={false}
                          glow={hoverSlot === index}
                        />
                      </motion.button>
                    ) : (
                      <motion.button
                        key="empty"
                        type="button"
                        onClick={() => medals.onSlotTap(index)}
                        className={`flex size-8 items-center justify-center rounded-full border-2 border-dashed text-xs font-bold transition ${
                          highlighted
                            ? 'border-cyan-200 bg-cyan-300/30 text-cyan-50 shadow-[0_0_18px_rgba(103,232,249,0.8)]'
                            : 'border-white/50 bg-black/20 text-white/70'
                        }`}
                        aria-label={`Empty slot: ${slot.label}`}
                        animate={
                          highlighted ? { scale: [1, 1.12, 1] } : { scale: 1 }
                        }
                        transition={
                          highlighted
                            ? {
                                duration: 1.2,
                                repeat: Number.POSITIVE_INFINITY,
                              }
                            : {}
                        }
                      >
                        +
                      </motion.button>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
        </div>
      </div>
      {children}
    </div>
  );
}
