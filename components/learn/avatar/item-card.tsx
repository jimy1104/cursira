'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import type { ShopItem } from '@/lib/learn/avatar/catalog';
import type { AvatarLook } from '@/lib/learn/types';
import type { AvatarCrop } from '@/lib/learn/avatar/render';
import { PixelAvatar } from './pixel-avatar';
import { PixelPet } from './pixel-pet';
import { PixelCoin } from './pixel-coin';

export type ItemState = 'equipped' | 'owned' | 'buyable' | 'locked';

/**
 * Shop/closet card (Focus Town-style): thumbnail on a scalloped blob, name,
 * and one action – Remove (equipped) · Equip (owned) · price (buy, 2 taps).
 */
export function ItemCard({
  item,
  preview,
  state,
  coins,
  onBuy,
  onEquip,
  onRemove,
  onPreview,
  crop = 'full',
}: {
  item: ShopItem;
  preview: AvatarLook;
  state: ItemState;
  coins: number;
  onBuy: () => Promise<boolean>;
  onEquip: () => void;
  onRemove?: () => void;
  onPreview?: () => void;
  crop?: AvatarCrop;
}) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [burst, setBurst] = useState(0);
  const missing = Math.max(0, item.price - coins);

  async function buy() {
    if (!confirm) {
      setConfirm(true);
      onPreview?.();
      setTimeout(() => setConfirm(false), 3500);
      return;
    }
    setBusy(true);
    const ok = await onBuy();
    setBusy(false);
    setConfirm(false);
    if (ok) setBurst((b) => b + 1);
  }

  const ring =
    state === 'equipped'
      ? 'border-emerald-400 shadow-[0_0_0_1px_rgba(52,211,153,0.6),0_8px_20px_rgba(16,185,129,0.25)]'
      : 'border-white/10';

  return (
    <motion.div
      layout
      className={`relative flex flex-col overflow-hidden rounded-[18px] border-2 bg-[#1d2130] ${ring}`}
    >
      {item.price === 0 && state !== 'equipped' && (
        <span className="absolute left-2 top-2 z-10 rounded-full bg-sky-400/90 px-1.5 py-[1px] text-[9px] font-black uppercase tracking-wider text-slate-900">
          Free
        </span>
      )}
      {state === 'equipped' && (
        <span className="absolute right-2 top-2 z-10 flex size-5 items-center justify-center rounded-full bg-emerald-400 text-[11px] font-black text-emerald-950">
          ✓
        </span>
      )}
      <button
        type="button"
        onClick={onPreview}
        className="relative mx-auto mt-2.5 flex size-[84px] items-center justify-center overflow-hidden"
        aria-label={`Preview ${item.label}`}
      >
        <span
          aria-hidden
          className="absolute inset-0 bg-[#f4ecdf]"
          style={{
            clipPath:
              'polygon(50% 0%,63% 6%,78% 4%,86% 16%,97% 25%,95% 40%,100% 52%,94% 65%,95% 79%,83% 86%,74% 98%,60% 95%,50% 100%,38% 95%,24% 98%,16% 86%,4% 79%,5% 64%,0% 50%,6% 38%,3% 24%,15% 15%,22% 3%,37% 6%)',
          }}
        />
        <span
          className={`relative ${state === 'locked' ? 'opacity-60 grayscale-[0.4]' : ''}`}
        >
          {item.kind === 'pet' ? (
            <PixelPet
              pet={item.key}
              size={64}
              animate={state !== 'locked'}
              react={false}
            />
          ) : (
            <PixelAvatar
              look={preview}
              size={crop === 'full' ? 62 : 70}
              crop={crop}
              animate={false}
            />
          )}
        </span>
      </button>
      <div className="px-2 pb-1 pt-1.5 text-center">
        <div className="line-clamp-1 text-[12px] font-extrabold leading-tight text-white">
          {item.label}
        </div>
        <div className="line-clamp-1 text-[10px] text-white/50">
          {item.blurb}
        </div>
      </div>
      <div className="mt-auto p-2 pt-1">
        {state === 'equipped' ? (
          <button
            type="button"
            onClick={onRemove}
            disabled={!onRemove}
            className="w-full rounded-full bg-[#ef4f5f] py-1.5 text-[12px] font-extrabold text-white shadow-[0_3px_0_#b8323f] transition active:translate-y-[2px] active:shadow-none disabled:opacity-50"
          >
            {onRemove ? 'Remove' : 'Wearing'}
          </button>
        ) : state === 'owned' ? (
          <button
            type="button"
            onClick={onEquip}
            className="w-full rounded-full bg-[#4f8cff] py-1.5 text-[12px] font-extrabold text-white shadow-[0_3px_0_#2f62c9] transition active:translate-y-[2px] active:shadow-none"
          >
            Equip
          </button>
        ) : (
          <button
            type="button"
            onClick={buy}
            disabled={busy || state === 'locked'}
            title={
              state === 'locked' ? `${missing} more coins needed` : undefined
            }
            className={`flex w-full items-center justify-center gap-1 rounded-full py-1.5 text-[12px] font-extrabold transition active:translate-y-[2px] active:shadow-none ${
              state === 'locked'
                ? 'cursor-not-allowed bg-white/10 text-white/45'
                : confirm
                  ? 'bg-[#3ecf8e] text-emerald-950 shadow-[0_3px_0_#22985f]'
                  : 'bg-[#ffd25a] text-amber-950 shadow-[0_3px_0_#c99a22]'
            }`}
          >
            {confirm ? (
              busy ? (
                '…'
              ) : (
                'Buy it!'
              )
            ) : (
              <>
                <PixelCoin size={13} /> {item.price}
              </>
            )}
          </button>
        )}
        {state === 'locked' && (
          <div className="mt-1 text-center text-[9px] font-semibold text-white/40">
            need {missing} more
          </div>
        )}
      </div>
      <AnimatePresence>
        {burst > 0 && (
          <motion.div
            key={burst}
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
            initial={{ opacity: 1 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 1.2 }}
          >
            {Array.from({ length: 8 }, (_, i) => (
              <motion.span
                // biome-ignore lint/suspicious/noArrayIndexKey: decorative burst
                key={i}
                className="absolute"
                initial={{ x: 0, y: 0, scale: 0.6 }}
                animate={{
                  x: Math.cos((i / 8) * 6.28) * 60,
                  y: Math.sin((i / 8) * 6.28) * 60,
                  scale: 1,
                }}
                transition={{ duration: 0.8, ease: 'easeOut' }}
              >
                <PixelCoin size={14} />
              </motion.span>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
