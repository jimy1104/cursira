'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import {
  EYE_COLORS,
  EYES,
  FACE_SHAPES,
  HAIR_COLORS,
  HAIRSTYLES,
  ITEMS,
  MOUTHS,
  OUTFIT_COLORS,
  OUTFITS,
  ownsItem,
  SKIN_TONES,
  type ShopItem,
  toggleAccessory,
} from '@/lib/learn/avatar/catalog';
import { normalizeHex } from '@/lib/learn/color';
import type { AvatarLook } from '@/lib/learn/types';
import { ColorStudio, SwatchRow } from './color-tools';
import { ItemCard, type ItemState } from './item-card';
import { PixelAvatar } from './pixel-avatar';

export const CREATOR_TABS = [
  { id: 'face', label: 'Face' },
  { id: 'skin', label: 'Skin' },
  { id: 'eyes', label: 'Eyes' },
  { id: 'hair', label: 'Hair' },
  { id: 'outfit', label: 'Outfit' },
  { id: 'items', label: 'Items' },
] as const;
export type CreatorTab = (typeof CREATOR_TABS)[number]['id'];

function OptionTile({
  selected,
  label,
  onClick,
  children,
}: {
  selected: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.93 }}
      onClick={onClick}
      aria-pressed={selected}
      aria-label={label}
      title={label}
      className={`relative flex flex-col items-center rounded-2xl bg-[#f4ecdf] pb-1 pt-1.5 transition ${
        selected
          ? 'ring-[3px] ring-[#4f8cff] ring-offset-2 ring-offset-[#151826]'
          : 'ring-1 ring-black/10 hover:-translate-y-0.5'
      }`}
    >
      {children}
      <span className="mt-0.5 line-clamp-1 px-1 text-[10px] font-bold text-[#6b5a4a]">
        {label}
      </span>
      {selected && (
        <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-[#4f8cff] text-[10px] font-black text-white ring-2 ring-[#151826]">
          ✓
        </span>
      )}
    </motion.button>
  );
}

function ColorLine({
  colors,
  value,
  onPick,
  recent,
  onRecent,
  label,
  known,
}: {
  known?: string[];
  colors: string[];
  value: string;
  onPick: (hex: string) => void;
  recent: string[];
  onRecent: (hex: string) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const custom = !(known ?? colors).some(
    (c) => normalizeHex(c) === normalizeHex(value),
  );
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <SwatchRow
          colors={colors}
          value={value}
          onPick={(c) => onPick(c)}
          label={label}
        />
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className={`relative flex size-8 items-center justify-center rounded-full text-sm font-black text-white shadow ring-2 transition ${
            open || custom ? 'ring-white' : 'ring-white/25 hover:ring-white/60'
          }`}
          style={{
            background: custom
              ? value
              : 'conic-gradient(from 0deg,#ff5d5d,#ffd34d,#5ee07a,#4fd1ff,#7c5cff,#ff5dc8,#ff5d5d)',
          }}
          title="Any color"
          aria-label={`Custom ${label.toLowerCase()}`}
        >
          {!custom && <span className="drop-shadow">+</span>}
        </button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="rounded-2xl bg-black/25 p-3">
              <ColorStudio
                value={value}
                recent={recent}
                compact
                onChange={(hex, { commit }) => {
                  onPick(hex);
                  if (commit) onRecent(hex);
                }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const Section = ({
  title,
  children,
}: { title: string; children: React.ReactNode }) => (
  <section className="flex flex-col gap-2.5">
    <h3 className="text-[11px] font-black uppercase tracking-[0.18em] text-white/50">
      {title}
    </h3>
    {children}
  </section>
);

const grid = 'grid grid-cols-4 gap-2.5 sm:grid-cols-5';

export function itemState(
  look: AvatarLook,
  item: ShopItem,
  owned: string[],
  coins: number,
): ItemState {
  const on =
    item.kind === 'outfit'
      ? look.outfit === item.key
      : look.items.includes(item.key);
  if (on) return 'equipped';
  if (ownsItem(owned, item.id)) return 'owned';
  return coins >= item.price ? 'buyable' : 'locked';
}

export function previewWith(look: AvatarLook, item: ShopItem): AvatarLook {
  return item.kind === 'outfit'
    ? { ...look, outfit: item.key }
    : toggleAccessory(look, item.key, true);
}

/**
 * The tabbed closet (Face · Skin · Eyes · Hair · Outfit · Items). Edits a
 * draft look through `onLook`; buying is immediate (coins), equipping is
 * part of the draft until the parent saves.
 */
export function CreatorPanel({
  look,
  onLook,
  ownedIds,
  coins,
  recent,
  onRecent,
  onBuy,
  tab,
  onTab,
  hideTabs = false,
}: {
  look: AvatarLook;
  onLook: (look: AvatarLook) => void;
  ownedIds: string[];
  coins: number;
  recent: string[];
  onRecent: (hex: string) => void;
  onBuy: (itemId: string) => Promise<boolean>;
  tab: CreatorTab;
  onTab: (tab: CreatorTab) => void;
  hideTabs?: boolean;
}) {
  const set = (patch: Partial<AvatarLook>) => onLook({ ...look, ...patch });
  const head = (l: AvatarLook) => (
    <PixelAvatar look={l} size={58} crop="head" animate={false} />
  );

  const shopCards = (items: ShopItem[]) => (
    <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
      {items.map((it) => {
        const state = itemState(look, it, ownedIds, coins);
        return (
          <ItemCard
            key={it.id}
            item={it}
            crop={it.kind === 'item' ? 'head' : 'full'}
            preview={previewWith(
              { ...look, items: it.kind === 'item' ? [] : look.items },
              it,
            )}
            state={state}
            coins={coins}
            onBuy={async () => {
              const ok = await onBuy(it.id);
              if (ok) onLook(previewWith(look, it));
              return ok;
            }}
            onEquip={() => onLook(previewWith(look, it))}
            onRemove={
              it.kind === 'item'
                ? () => onLook(toggleAccessory(look, it.key, false))
                : undefined
            }
          />
        );
      })}
    </div>
  );

  return (
    <div className="flex flex-col gap-3">
      {!hideTabs && (
        <div
          className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto rounded-full bg-black/35 p-1"
          role="tablist"
          aria-label="Customize"
        >
          {CREATOR_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => onTab(t.id)}
              className={`relative flex-1 whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-extrabold transition ${
                tab === t.id
                  ? 'text-[#1b1f2e]'
                  : 'text-white/65 hover:text-white'
              }`}
            >
              {tab === t.id && (
                <motion.span
                  layoutId="creator-tab-pill"
                  className="absolute inset-0 rounded-full bg-[#f4ecdf] shadow"
                  transition={{ type: 'spring', stiffness: 500, damping: 34 }}
                />
              )}
              <span className="relative">{t.label}</span>
            </button>
          ))}
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.16 }}
          className="flex flex-col gap-5"
        >
          {tab === 'face' && (
            <>
              <Section title="Face shape">
                <div className={grid}>
                  {FACE_SHAPES.map((f) => (
                    <OptionTile
                      key={f.id}
                      label={f.label}
                      selected={look.face === f.id}
                      onClick={() => set({ face: f.id })}
                    >
                      {head({ ...look, face: f.id })}
                    </OptionTile>
                  ))}
                </div>
              </Section>
              <Section title="Mouth">
                <div className={grid}>
                  {MOUTHS.map((m) => (
                    <OptionTile
                      key={m.id}
                      label={m.label}
                      selected={look.mouth === m.id}
                      onClick={() => set({ mouth: m.id })}
                    >
                      {head({ ...look, mouth: m.id })}
                    </OptionTile>
                  ))}
                </div>
              </Section>
              <label className="flex cursor-pointer items-center justify-between rounded-2xl bg-white/5 px-4 py-3 text-sm font-bold">
                Rosy cheeks
                <input
                  type="checkbox"
                  checked={look.blush}
                  onChange={(e) => set({ blush: e.target.checked })}
                  className="size-5 accent-pink-400"
                />
              </label>
            </>
          )}

          {tab === 'skin' && (
            <Section title="Skin tone">
              <div className="grid grid-cols-5 gap-3">
                {SKIN_TONES.map((c) => {
                  const on = normalizeHex(c) === normalizeHex(look.skin);
                  return (
                    <motion.button
                      key={c}
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      onClick={() => set({ skin: c })}
                      aria-pressed={on}
                      aria-label={`Skin ${c}`}
                      className={`relative aspect-square rounded-full shadow-[inset_0_-6px_0_rgba(0,0,0,0.12)] ring-2 transition ${
                        on
                          ? 'ring-[#4f8cff] ring-offset-2 ring-offset-[#151826]'
                          : 'ring-transparent hover:scale-105'
                      }`}
                      style={{ background: c }}
                    >
                      {on && (
                        <span className="absolute -right-0.5 -top-0.5 flex size-5 items-center justify-center rounded-full bg-[#4f8cff] text-[10px] font-black text-white">
                          ✓
                        </span>
                      )}
                    </motion.button>
                  );
                })}
              </div>
              <ColorLine
                colors={[]}
                known={SKIN_TONES}
                value={look.skin}
                onPick={(c) => set({ skin: c })}
                recent={recent}
                onRecent={onRecent}
                label="Skin color"
              />
            </Section>
          )}

          {tab === 'eyes' && (
            <>
              <Section title="Eye color">
                <ColorLine
                  colors={EYE_COLORS}
                  value={look.eyeColor}
                  onPick={(c) => set({ eyeColor: c })}
                  recent={recent}
                  onRecent={onRecent}
                  label="Eye color"
                />
              </Section>
              <Section title="Eyes">
                <div className={grid}>
                  {EYES.map((e) => (
                    <OptionTile
                      key={e.id}
                      label={e.label}
                      selected={look.eyes === e.id}
                      onClick={() => set({ eyes: e.id })}
                    >
                      {head({ ...look, eyes: e.id })}
                    </OptionTile>
                  ))}
                </div>
              </Section>
            </>
          )}

          {tab === 'hair' && (
            <>
              <Section title="Hair color">
                <ColorLine
                  colors={HAIR_COLORS}
                  value={look.hairColor}
                  onPick={(c) => set({ hairColor: c })}
                  recent={recent}
                  onRecent={onRecent}
                  label="Hair color"
                />
              </Section>
              <Section title="Hairstyle">
                <div className={grid}>
                  {HAIRSTYLES.map((h) => (
                    <OptionTile
                      key={h.id}
                      label={h.label}
                      selected={look.hair === h.id}
                      onClick={() => set({ hair: h.id })}
                    >
                      {head({ ...look, hair: h.id })}
                    </OptionTile>
                  ))}
                </div>
              </Section>
            </>
          )}

          {tab === 'outfit' && (
            <>
              <Section title="Outfit color">
                <ColorLine
                  colors={OUTFIT_COLORS}
                  value={look.outfitColor}
                  onPick={(c) => set({ outfitColor: c })}
                  recent={recent}
                  onRecent={onRecent}
                  label="Outfit color"
                />
              </Section>
              <Section title="Outfits">{shopCards(OUTFITS)}</Section>
            </>
          )}

          {tab === 'items' && (
            <Section title="Accessories · one per spot">
              {shopCards(ITEMS)}
            </Section>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
