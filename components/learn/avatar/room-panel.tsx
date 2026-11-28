'use client';

import { motion } from 'framer-motion';
import { useState } from 'react';
import { ROOM_THEMES } from '@/lib/learn/avatar/catalog';
import type { RoomStyle } from '@/lib/learn/types';
import { ColorStudio } from './color-tools';
import { RoomBackdrop } from './room-backdrop';

const MODES: { id: RoomStyle['mode']; label: string }[] = [
  { id: 'solid', label: 'Color' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'theme', label: 'Scene' },
];

/** Background editor: honeycomb / free color, 2-color gradient or a scene. */
export function RoomPanel({
  room,
  onRoom,
  recent,
  onRecent,
}: {
  room: RoomStyle;
  /** Live change; `commit` is true when a drag ends / a swatch is tapped. */
  onRoom: (room: RoomStyle, commit: boolean) => void;
  recent: string[];
  onRecent: (hex: string) => void;
}) {
  const [target, setTarget] = useState<'color' | 'color2'>('color');
  const editing = room.mode === 'solid' ? 'color' : target;

  return (
    <div className="flex flex-col gap-4">
      <div
        className="flex rounded-full bg-black/35 p-1"
        role="tablist"
        aria-label="Background type"
      >
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={room.mode === m.id}
            onClick={() => onRoom({ ...room, mode: m.id }, true)}
            className={`relative flex-1 rounded-full px-3 py-2 text-[13px] font-extrabold transition ${
              room.mode === m.id
                ? 'text-[#1b1f2e]'
                : 'text-white/65 hover:text-white'
            }`}
          >
            {room.mode === m.id && (
              <motion.span
                layoutId="room-mode-pill"
                className="absolute inset-0 rounded-full bg-[#f4ecdf]"
                transition={{ type: 'spring', stiffness: 500, damping: 34 }}
              />
            )}
            <span className="relative">{m.label}</span>
          </button>
        ))}
      </div>

      {room.mode === 'theme' && (
        <div className="grid grid-cols-4 gap-2">
          {ROOM_THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onRoom({ ...room, theme: t.id }, true)}
              aria-pressed={room.theme === t.id}
              className={`relative overflow-hidden rounded-2xl text-left transition ${
                room.theme === t.id
                  ? 'ring-[3px] ring-[#4f8cff]'
                  : 'ring-1 ring-white/15 hover:ring-white/40'
              }`}
            >
              <div className="relative aspect-[4/3]">
                <RoomBackdrop room={{ ...room, theme: t.id }} />
              </div>
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2 pb-1 pt-3 text-[11px] font-extrabold text-white">
                {t.label}
              </span>
            </button>
          ))}
        </div>
      )}

      {room.mode !== 'solid' && (
        <div className="flex gap-2">
          {(['color', 'color2'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTarget(k)}
              aria-pressed={editing === k}
              className={`flex flex-1 items-center gap-2 rounded-2xl px-3 py-2 text-left text-xs font-bold transition ${
                editing === k
                  ? 'bg-white/15 ring-2 ring-white/70'
                  : 'bg-white/5 ring-1 ring-white/10'
              }`}
            >
              <span
                className="size-6 rounded-full ring-2 ring-white/60"
                style={{ background: room[k] }}
              />
              {room.mode === 'gradient'
                ? k === 'color'
                  ? 'Top color'
                  : 'Bottom color'
                : k === 'color'
                  ? room.theme === 'reef'
                    ? 'Water'
                    : room.theme === 'space'
                      ? 'Sky'
                      : 'Walls'
                  : 'Accents'}
            </button>
          ))}
        </div>
      )}

      <ColorStudio
        value={room[editing]}
        recent={recent}
        onChange={(hex, { commit }) => {
          onRoom({ ...room, [editing]: hex }, commit);
          if (commit) onRecent(hex);
        }}
      />
    </div>
  );
}
