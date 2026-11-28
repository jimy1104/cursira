'use client';

import { useState } from 'react';
import {
  PETS,
  SHOP,
  type ShopItem,
  type ShopKind,
} from '@/lib/learn/avatar/catalog';
import type { AvatarLook } from '@/lib/learn/types';
import { cardCrop, cardPreview, itemState, previewWith } from './creator';
import { ItemCard } from './item-card';
import { PixelCoin } from './pixel-coin';

type Filter = 'all' | ShopKind | 'owned';

/** Item shop: Buy → Equip → Remove, straight against the progress API. */
export function ShopPanel({
  look,
  ownedIds,
  coins,
  onBuy,
  onEquip,
  onPreview,
}: {
  look: AvatarLook;
  ownedIds: string[];
  coins: number;
  onBuy: (itemId: string) => Promise<boolean>;
  onEquip: (itemId: string, equipped: boolean) => void;
  onPreview: (look: AvatarLook | null) => void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  // pets first: they're the headline of the shop
  const all: ShopItem[] = [...PETS, ...SHOP.filter((s) => s.kind !== 'pet')];
  const visible = all.filter((it) => {
    if (filter === 'all') return true;
    if (filter === 'owned')
      return (
        itemState(look, it, ownedIds, coins) === 'owned' ||
        itemState(look, it, ownedIds, coins) === 'equipped'
      );
    return it.kind === filter;
  });
  const count = (f: Filter) =>
    f === 'all'
      ? all.length
      : all.filter((it) =>
          f === 'owned'
            ? ['owned', 'equipped'].includes(
                itemState(look, it, ownedIds, coins),
              )
            : it.kind === f,
        ).length;
  const chips: { id: Filter; label: string; icon: string }[] = [
    { id: 'all', label: 'All', icon: '🧺' },
    { id: 'pet', label: 'Pets', icon: '🐙' },
    { id: 'outfit', label: 'Tops', icon: '👕' },
    { id: 'bottom', label: 'Bottoms', icon: '👖' },
    { id: 'shoes', label: 'Shoes', icon: '👟' },
    { id: 'outer', label: 'Layers', icon: '🧥' },
    { id: 'item', label: 'Accessories', icon: '🎀' },
    { id: 'owned', label: 'Mine', icon: '💖' },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-gradient-to-r from-amber-300/20 to-pink-400/10 px-3 py-2.5 text-xs text-white/75 ring-1 ring-amber-200/20">
        <span>
          Earn coins: <b className="text-white">+5</b> per right answer ·{' '}
          <b className="text-white">+50</b> per skill · streak bonus up to{' '}
          <b className="text-white">+60</b>
        </span>
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-black/30 px-2.5 py-1 text-sm font-black text-amber-200">
          <PixelCoin size={14} /> {coins}
        </span>
      </div>
      <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {chips.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setFilter(c.id)}
            aria-pressed={filter === c.id}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold ring-1 transition ${
              filter === c.id
                ? 'bg-white/15 text-white ring-white/50'
                : 'bg-black/25 text-white/65 ring-white/10 hover:text-white'
            }`}
          >
            <span aria-hidden>{c.icon}</span>
            {c.label}
            <span className="text-white/45">{count(c.id)}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
        {visible.map((it) => {
          const state = itemState(look, it, ownedIds, coins);
          return (
            <ItemCard
              key={it.id}
              item={it}
              crop={cardCrop(it)}
              preview={cardPreview(look, it)}
              state={state}
              coins={coins}
              onBuy={() => onBuy(it.id)}
              onEquip={() => onEquip(it.id, true)}
              onRemove={
                it.kind !== 'outfit' ? () => onEquip(it.id, false) : undefined
              }
              onPreview={() => onPreview(previewWith(look, it))}
            />
          );
        })}
      </div>
    </div>
  );
}
