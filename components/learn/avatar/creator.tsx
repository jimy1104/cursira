'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import {
  AUTO,
  BOTTOM_COLORS,
  BOTTOMS,
  BUILDS,
  EYE_COLORS,
  EYES,
  FACE_SHAPES,
  getOutfit,
  HAIR_COLORS,
  HAIRSTYLES,
  HEIGHTS,
  ITEMS,
  isEquipped,
  MAX_PET_NAME,
  MOUTHS,
  NONE,
  OUTERS,
  OUTFIT_COLORS,
  OUTFITS,
  ownsItem,
  PETS,
  petName,
  SHOE_COLORS,
  SHOES,
  SKIN_TONES,
  type ShopItem,
  sanitizePetNames,
  withItem,
  withoutItem,
} from '@/lib/learn/avatar/catalog';
import { normalizeHex } from '@/lib/learn/color';
import type { AvatarLook } from '@/lib/learn/types';
import { ColorStudio, SwatchRow } from './color-tools';
import { ItemCard, type ItemState } from './item-card';
import { PixelAvatar } from './pixel-avatar';
import { PixelPet } from './pixel-pet';

export const CREATOR_TABS = [
  { id: 'face', label: 'Face' },
  { id: 'skin', label: 'Skin' },
  { id: 'body', label: 'Body' },
  { id: 'eyes', label: 'Eyes' },
  { id: 'hair', label: 'Hair' },
  { id: 'outfit', label: 'Tops' },
  { id: 'bottoms', label: 'Bottoms' },
  { id: 'shoes', label: 'Shoes' },
  { id: 'layers', label: 'Layers' },
  { id: 'items', label: 'Items' },
  { id: 'pets', label: 'Pets' },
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
  if (isEquipped(look, item)) return 'equipped';
  if (ownsItem(owned, item.id)) return 'owned';
  return coins >= item.price ? 'buyable' : 'locked';
}

export const previewWith = withItem;

/** Card thumbnail: accessories crop to the head, bottoms/shoes to the legs. */
export function cardCrop(item: ShopItem): 'full' | 'head' | 'legs' {
  if (item.kind === 'item') return 'head';
  if (item.kind === 'bottom' || item.kind === 'shoes') return 'legs';
  return 'full';
}

/** The look shown on a card: just that piece, on top of the current look. */
export function cardPreview(look: AvatarLook, item: ShopItem): AvatarLook {
  const base = { ...look, items: item.kind === 'item' ? [] : look.items };
  // bottoms/shoes need a top that shows them (not the box / a one-piece)
  if (
    (item.kind === 'bottom' || item.kind === 'shoes' || item.kind === 'outer') &&
    (getOutfit(look.outfit)?.noLayers ||
      (item.kind === 'bottom' && getOutfit(look.outfit)?.onePiece))
  )
    base.outfit = 'tee';
  return withItem(base, item);
}

/** "Auto" / "None" tile for the separate-piece tabs. */
function EmptyPieceTile({
  selected,
  label,
  onClick,
}: {
  selected: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`flex min-h-[150px] flex-col items-center justify-center gap-1 rounded-[18px] border-2 border-dashed px-2 text-center text-xs font-extrabold transition ${
        selected
          ? 'border-emerald-400 bg-emerald-400/10 text-emerald-200'
          : 'border-white/20 text-white/60 hover:border-white/40 hover:text-white'
      }`}
    >
      <span className="text-2xl" aria-hidden>
        {selected ? '✓' : '↺'}
      </span>
      {label}
    </button>
  );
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

  const shopCards = (items: ShopItem[], lead?: React.ReactNode) => (
    <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
      {lead}
      {items.map((it) => {
        const state = itemState(look, it, ownedIds, coins);
        return (
          <ItemCard
            key={it.id}
            item={it}
            crop={cardCrop(it)}
            preview={cardPreview(look, it)}
            state={state}
            coins={coins}
            onBuy={async () => {
              const ok = await onBuy(it.id);
              if (ok) onLook(withItem(look, it));
              return ok;
            }}
            onEquip={() => onLook(withItem(look, it))}
            onRemove={
              it.kind !== 'outfit'
                ? () => onLook(withoutItem(look, it))
                : undefined
            }
          />
        );
      })}
    </div>
  );
  const top = getOutfit(look.outfit);
  const layerHint = (what: string) =>
    top?.noLayers ? (
      <p className="rounded-2xl bg-amber-300/10 px-3 py-2 text-xs font-semibold text-amber-100/90 ring-1 ring-amber-200/20">
        {top.label} covers everything – pick another top to show {what}.
      </p>
    ) : null;
  const full = (l: AvatarLook) => (
    <PixelAvatar look={l} size={52} animate={false} />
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

          {tab === 'body' && (
            <>
              <Section title="Build">
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                  {BUILDS.map((b) => (
                    <OptionTile
                      key={b.id}
                      label={b.label}
                      selected={(look.build ?? 'regular') === b.id}
                      onClick={() => set({ build: b.id })}
                    >
                      {full({ ...look, build: b.id })}
                    </OptionTile>
                  ))}
                </div>
              </Section>
              <Section title="Height">
                <div className="grid grid-cols-3 gap-2.5">
                  {HEIGHTS.map((h) => (
                    <OptionTile
                      key={h.id}
                      label={h.label}
                      selected={(look.height ?? 'regular') === h.id}
                      onClick={() => set({ height: h.id })}
                    >
                      {full({ ...look, height: h.id })}
                    </OptionTile>
                  ))}
                </div>
              </Section>
            </>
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
              <Section title="Tops & outfits">{shopCards(OUTFITS)}</Section>
            </>
          )}

          {tab === 'bottoms' && (
            <>
              {layerHint('bottoms')}
              {top?.onePiece && !top.noLayers && (
                <p className="rounded-2xl bg-sky-300/10 px-3 py-2 text-xs font-semibold text-sky-100/90 ring-1 ring-sky-200/20">
                  {top.label} is one piece – bottoms show with other tops.
                </p>
              )}
              <Section title="Bottoms color">
                <ColorLine
                  colors={BOTTOM_COLORS}
                  value={look.bottomColor ?? BOTTOM_COLORS[0]}
                  onPick={(c) => set({ bottomColor: c })}
                  recent={recent}
                  onRecent={onRecent}
                  label="Bottoms color"
                />
              </Section>
              <Section title="Bottoms">
                {shopCards(
                  BOTTOMS,
                  <EmptyPieceTile
                    label="Outfit's own"
                    selected={(look.bottom ?? AUTO) === AUTO}
                    onClick={() => set({ bottom: AUTO })}
                  />,
                )}
              </Section>
            </>
          )}

          {tab === 'shoes' && (
            <>
              {layerHint('shoes')}
              <Section title="Shoes color">
                <ColorLine
                  colors={SHOE_COLORS}
                  value={look.shoesColor ?? SHOE_COLORS[0]}
                  onPick={(c) => set({ shoesColor: c })}
                  recent={recent}
                  onRecent={onRecent}
                  label="Shoes color"
                />
              </Section>
              <Section title="Shoes">
                {shopCards(
                  SHOES,
                  <EmptyPieceTile
                    label="Outfit's own"
                    selected={(look.shoes ?? AUTO) === AUTO}
                    onClick={() => set({ shoes: AUTO })}
                  />,
                )}
              </Section>
            </>
          )}

          {tab === 'layers' && (
            <>
              {layerHint('layers')}
              <Section title="Layer color">
                <ColorLine
                  colors={OUTFIT_COLORS}
                  value={look.outerColor ?? OUTFIT_COLORS[0]}
                  onPick={(c) => set({ outerColor: c })}
                  recent={recent}
                  onRecent={onRecent}
                  label="Layer color"
                />
              </Section>
              <Section title="Jackets, capes & more">
                {shopCards(
                  OUTERS,
                  <EmptyPieceTile
                    label="No layer"
                    selected={(look.outer ?? NONE) === NONE}
                    onClick={() => set({ outer: NONE })}
                  />,
                )}
              </Section>
            </>
          )}

          {tab === 'items' && (
            <Section title="Accessories · one per spot">
              {shopCards(ITEMS)}
            </Section>
          )}

          {tab === 'pets' && (
            <>
              {look.pet && look.pet !== NONE && (
                <div className="flex items-center gap-3 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
                  <PixelPet pet={look.pet} size={52} jumpKey={look.pet} />
                  <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-black uppercase tracking-[0.14em] text-white/50">
                    Name your buddy
                    <input
                      value={look.petNames?.[look.pet] ?? ''}
                      placeholder={petName(look)}
                      maxLength={MAX_PET_NAME}
                      onChange={(e) => {
                        const key = look.pet as string;
                        set({
                          petNames: {
                            ...look.petNames,
                            [key]: e.target.value,
                          },
                        });
                      }}
                      onBlur={() =>
                        set({ petNames: sanitizePetNames(look.petNames) })
                      }
                      className="rounded-xl bg-black/30 px-3 py-2 text-sm font-extrabold normal-case tracking-normal text-white outline-none ring-1 ring-white/15 focus:ring-2 focus:ring-[#4f8cff]"
                    />
                  </label>
                </div>
              )}
              <Section title="Pets · one buddy at a time">
                {shopCards(
                  PETS,
                  <EmptyPieceTile
                    label="No pet"
                    selected={(look.pet ?? NONE) === NONE}
                    onClick={() => set({ pet: NONE })}
                  />,
                )}
              </Section>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
