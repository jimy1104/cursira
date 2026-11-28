'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { cx, PrimaryButton } from '@/components/learn/lesson/glass';
import type { SequenceTask, Tile } from '@/lib/learn/tutor/types';

export function ExplainInput({
  onSubmit,
  disabled,
  placeholder = 'Explain it in your own words, like you’re teaching a tiny cat…',
  cta = 'Teach Valko 🐾',
}: {
  onSubmit: (text: string) => void;
  disabled?: boolean;
  placeholder?: string;
  cta?: string;
}) {
  const [text, setText] = useState('');
  const words = (text.trim().match(/\S+/g) ?? []).length;
  const send = () => {
    if (text.trim().length >= 2 && !disabled) {
      onSubmit(text.trim());
      setText('');
    }
  };
  return (
    <form
      className="relative z-[1] flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <label className="sr-only" htmlFor="tv-answer">
        Your explanation
      </label>
      <textarea
        id="tv-answer"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send();
        }}
        rows={4}
        maxLength={3000}
        disabled={disabled}
        placeholder={placeholder}
        className="w-full resize-y rounded-3xl border-2 border-pink-200/50 bg-white/95 px-4 py-3 text-[15px] font-medium text-[#3b1736] shadow-[0_4px_0_rgba(255,170,210,0.5)] outline-none placeholder:text-pink-300 focus:border-pink-300"
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-pink-50/70">
          {words} {words === 1 ? 'word' : 'words'} · say it simply, no copying ✍️
        </span>
        <PrimaryButton onClick={send} disabled={disabled || text.trim().length < 2} className="!from-pink-300 !to-fuchsia-400 shadow-pink-500/30">
          {cta}
        </PrimaryButton>
      </div>
    </form>
  );
}

export type TileState = 'right' | 'wrong' | 'moved' | undefined;

function TileButton({ tile, state, used, onClick, index, reveal }: { tile: Tile; state?: TileState; used?: boolean; onClick?: () => void; index?: number; reveal?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={!onClick} data-state={state} data-used={used ? 'true' : undefined} className="tv-tile w-full" aria-label={`${tile.label}${reveal && tile.reveal ? ` (${tile.reveal})` : ''}`}>
      {index !== undefined && (
        <span className="absolute -left-1.5 -top-1.5 flex size-6 items-center justify-center rounded-full bg-pink-400 text-[11px] font-black text-white shadow">{index + 1}</span>
      )}
      <span className="tv-tile-emoji" aria-hidden>
        {tile.emoji}
      </span>
      <span>{tile.label}</span>
      {reveal && tile.reveal && <span className="rounded-full bg-pink-100 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-pink-600">{tile.reveal}</span>}
    </button>
  );
}

/**
 * Emoji / steps builder: tap tiles from the palette to put them in order;
 * tap a tile in the answer to take it back. Traps are allowed (and graded).
 */
export function SequenceBuilder({
  task,
  mode,
  onSubmit,
  disabled,
  result,
}: {
  task: SequenceTask;
  mode: 'emoji' | 'steps';
  onSubmit: (ids: string[]) => void;
  disabled?: boolean;
  /** After checking: show which tiles were right. */
  result?: { inOrder: string[]; misplaced: string[]; extra: string[] };
}) {
  const [chosen, setChosen] = useState<string[]>([]);
  const byId = new Map(task.palette.map((t) => [t.id, t]));
  const locked = disabled || !!result;
  const stateOf = (id: string): TileState =>
    !result ? undefined : result.inOrder.includes(id) ? 'right' : result.misplaced.includes(id) ? 'moved' : 'wrong';
  return (
    <div className="relative z-[1] flex flex-col gap-3">
      <div className="tv-tray p-2.5">
        <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-widest text-pink-100/80">
          {mode === 'emoji' ? `Your signs for “${task.phrase}”` : 'Your steps, in order'}
        </p>
        {chosen.length === 0 ? (
          <p className="px-1 py-5 text-center text-sm text-pink-50/60">Tap {mode === 'emoji' ? 'handshapes' : 'steps'} below to add them here ⬇️</p>
        ) : (
          <ol className={cx('grid gap-2.5', mode === 'emoji' ? 'grid-cols-3 sm:grid-cols-5' : 'grid-cols-2 sm:grid-cols-3')}>
            <AnimatePresence initial={false}>
              {chosen.map((id, i) => {
                const t = byId.get(id);
                if (!t) return null;
                return (
                  <motion.li key={id} layout initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }}>
                    <TileButton tile={t} index={i} state={stateOf(id)} reveal={!!result} onClick={locked ? undefined : () => setChosen((c) => c.filter((_, j) => j !== i))} />
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ol>
        )}
      </div>
      {!result && (
        <>
          <ul className={cx('grid gap-2.5', mode === 'emoji' ? 'grid-cols-3 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3')}>
            {task.palette.map((t) => {
              const used = chosen.includes(t.id);
              return (
                <li key={t.id}>
                  <TileButton tile={t} used={used} onClick={locked || used ? undefined : () => setChosen((c) => [...c, t.id])} />
                </li>
              );
            })}
          </ul>
          <div className="flex items-center justify-between gap-2">
            <button type="button" className="text-xs font-semibold text-pink-100/80 underline-offset-2 hover:underline disabled:opacity-40" disabled={!chosen.length || locked} onClick={() => setChosen([])}>
              ↺ Clear
            </button>
            <PrimaryButton disabled={locked || !chosen.length} onClick={() => onSubmit(chosen)} className="!from-pink-300 !to-fuchsia-400 shadow-pink-500/30">
              {mode === 'emoji' ? 'Sign it to Valko 🤟' : 'Show Valko 🐾'}
            </PrimaryButton>
          </div>
        </>
      )}
    </div>
  );
}
