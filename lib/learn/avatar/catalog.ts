// Client-safe catalog for the pixel character: every face/eye/hair/outfit/
// accessory id, shop prices and look validation. The server imports this to
// validate POST /api/progress/profile, the UI imports it to build the sheets.
import { isHex, normalizeHex, seededRandom } from '../color';
import type {
  AvatarItemSlot,
  AvatarLook,
  EyeStyle,
  FaceShape,
  MouthStyle,
  RoomStyle,
  RoomTheme,
} from '../types';

export interface Option<T extends string = string> {
  id: T;
  label: string;
}

export const FACE_SHAPES: Option<FaceShape>[] = [
  { id: 'round', label: 'Round' },
  { id: 'soft', label: 'Soft' },
  { id: 'oval', label: 'Oval' },
  { id: 'heart', label: 'Heart' },
  { id: 'square', label: 'Square' },
  { id: 'chubby', label: 'Mochi' },
];

export const MOUTHS: Option<MouthStyle>[] = [
  { id: 'cat', label: 'Kitty :3' },
  { id: 'smile', label: 'Smile' },
  { id: 'open', label: 'Yay!' },
  { id: 'grin', label: 'Grin' },
  { id: 'fang', label: 'Fang' },
  { id: 'o', label: 'Ooh' },
  { id: 'tongue', label: 'Bleh' },
  { id: 'flat', label: 'Meh' },
];

export const EYES: Option<EyeStyle>[] = [
  { id: 'sparkle', label: 'Sparkle' },
  { id: 'dot', label: 'Bean' },
  { id: 'round', label: 'Big' },
  { id: 'happy', label: 'Happy' },
  { id: 'sleepy', label: 'Sleepy' },
  { id: 'wink', label: 'Wink' },
  { id: 'cat', label: 'Cat' },
  { id: 'star', label: 'Starry' },
  { id: 'determined', label: 'Focused' },
];

export const SKIN_TONES: string[] = [
  '#ffe6d5',
  '#fcd5b5',
  '#f2bf94',
  '#e0a273',
  '#c4835a',
  '#9a6242',
  '#77472d',
  '#4f2f1f',
  '#bfe4ff', // merfolk
  '#cdeec0', // swamp sprite
];

export const EYE_COLORS: string[] = [
  '#3a2230',
  '#6b3e26',
  '#2f6fd6',
  '#2aa889',
  '#8e44d8',
  '#d8406a',
  '#e7a52b',
  '#4b5563',
];

export const HAIR_COLORS: string[] = [
  '#8f1d2c', // Valko red
  '#2a1d1a',
  '#5b3423',
  '#a8692f',
  '#f2cf6b',
  '#f3f0ea',
  '#ff8fbf',
  '#5fb8ff',
  '#7c5cff',
  '#36c48f',
  '#ff7a3d',
  '#9aa3ad',
];

export const OUTFIT_COLORS: string[] = [
  '#1f4e8c',
  '#2ed3c6',
  '#ff7a59',
  '#f2c94c',
  '#ef6fa8',
  '#7c5cff',
  '#3fbf6f',
  '#f4efe6',
  '#2b2d42',
  '#c0392b',
];

export const HAIRSTYLES: Option[] = [
  { id: 'messy', label: 'Valko mop' },
  { id: 'bob', label: 'Bob' },
  { id: 'long', label: 'Long' },
  { id: 'twintails', label: 'Twin tails' },
  { id: 'bun', label: 'Bun' },
  { id: 'ponytail', label: 'Ponytail' },
  { id: 'pixie', label: 'Pixie' },
  { id: 'spiky', label: 'Spiky' },
  { id: 'afro', label: 'Cloud' },
  { id: 'sidepart', label: 'Side part' },
  { id: 'mohawk', label: 'Mohawk' },
  { id: 'buzz', label: 'Buzz' },
  { id: 'braids', label: 'Braids' },
];

export interface ShopItem {
  id: string; // "outfit:<id>" or "item:<id>"
  kind: 'outfit' | 'item';
  key: string; // the id stored in AvatarLook.outfit / AvatarLook.items
  label: string;
  price: number; // 0 = free starter
  slot?: AvatarItemSlot;
  blurb: string;
}

const outfit = (
  key: string,
  label: string,
  price: number,
  blurb: string,
): ShopItem => ({
  id: `outfit:${key}`,
  kind: 'outfit',
  key,
  label,
  price,
  blurb,
});
const item = (
  key: string,
  label: string,
  slot: AvatarItemSlot,
  price: number,
  blurb: string,
): ShopItem => ({
  id: `item:${key}`,
  kind: 'item',
  key,
  label,
  slot,
  price,
  blurb,
});

export const OUTFITS: ShopItem[] = [
  outfit('box', "Valko's box", 0, 'The original. Cozy, cardboard, iconic.'),
  outfit('wetsuit', 'Wetsuit', 0, 'Ready for the reef.'),
  outfit('hoodie', 'Hoodie', 0, 'Big pocket, bigger comfort.'),
  outfit('tee', 'Tee & jeans', 0, 'The classic.'),
  outfit('sailor', 'Sailor top', 60, 'Crisp collar, tiny red bow.'),
  outfit('overalls', 'Overalls', 70, 'Gardening-core.'),
  outfit('sweater', 'Snowflake sweater', 90, 'Knitted by a grandma octopus.'),
  outfit('pajamas', 'Star pajamas', 80, 'For late-night study dives.'),
  outfit('dress', 'Sundress', 110, 'Twirls when you jump.'),
  outfit('puffer', 'Puffer jacket', 140, 'Fluffy fur collar.'),
  outfit('yukata', 'Yukata', 180, 'Festival-night vibes.'),
  outfit('astronaut', 'Astronaut suit', 320, 'From the abyss to the stars.'),
];

export const ITEMS: ShopItem[] = [
  item('cat-ears', 'Cat ears', 'ears', 0, "Just like Valko's."),
  item('snorkel', 'Snorkel mask', 'face', 80, 'See the reef clearly.'),
  item('glasses', 'Round glasses', 'face', 50, '+10 reading speed (probably).'),
  item('sunnies', 'Heart sunnies', 'face', 90, 'Too cool for the abyss.'),
  item('beanie', 'Beanie', 'head', 70, 'Warm ears, warm heart.'),
  item('headphones', 'Headphones', 'ears', 120, 'Podcast mode on.'),
  item('flower', 'Flower clip', 'clip', 40, 'Smells like sea breeze.'),
  item('bow', 'Big bow', 'clip', 45, 'Maximum cute.'),
  item('star-pin', 'Star pin', 'clip', 55, 'For star students.'),
  item('scarf', 'Cozy scarf', 'neck', 60, 'Knitted, long, dramatic.'),
  item(
    'party-hat',
    'Party hat',
    'head',
    65,
    'Every finished skill is a party.',
  ),
  item('horns', 'Little horns', 'head', 150, 'Infernal-punishment energy.'),
  item('halo', 'Halo', 'head', 200, 'Never skipped a streak.'),
  item('crown', 'Crown', 'head', 300, 'Royalty of the reef.'),
];

export const SHOP: ShopItem[] = [...OUTFITS, ...ITEMS];
const SHOP_BY_ID = new Map(SHOP.map((s) => [s.id, s]));
const ITEM_BY_KEY = new Map(ITEMS.map((s) => [s.key, s]));
const OUTFIT_BY_KEY = new Map(OUTFITS.map((s) => [s.key, s]));

export const getShopItem = (id: string) => SHOP_BY_ID.get(id);
export const getAccessory = (key: string) => ITEM_BY_KEY.get(key);
export const getOutfit = (key: string) => OUTFIT_BY_KEY.get(key);

/** Free starter items are always owned. */
export function ownsItem(ownedIds: readonly string[], id: string): boolean {
  const s = SHOP_BY_ID.get(id);
  if (!s) return false;
  return s.price === 0 || ownedIds.includes(id);
}

export const VALKO_LOOK: AvatarLook = {
  face: 'round',
  mouth: 'cat',
  skin: '#fcd5b5',
  blush: true,
  eyes: 'happy',
  eyeColor: '#3a2230',
  hair: 'messy',
  hairColor: '#8f1d2c',
  outfit: 'box',
  outfitColor: '#d9a066',
  items: ['cat-ears'],
};

export const DEFAULT_ROOM: RoomStyle = {
  mode: 'theme',
  color: '#7fd0ff',
  color2: '#ffd1e8',
  theme: 'bedroom',
};

export const ROOM_THEMES: Option<RoomTheme>[] = [
  { id: 'bedroom', label: 'Bedroom' },
  { id: 'reef', label: 'Reef' },
  { id: 'library', label: 'Library' },
  { id: 'space', label: 'Space' },
];

function pickId<T extends string>(
  list: Option<T>[],
  id: unknown,
  fallback: T,
): T {
  return list.some((o) => o.id === id) ? (id as T) : fallback;
}
const hexOr = (v: unknown, fallback: string) =>
  (isHex(v) && normalizeHex(v)) || fallback;

/**
 * Coerces anything (old JSON, client input) into a valid look. When
 * `ownedIds` is given, premium outfits/items the learner doesn't own are
 * dropped (outfit falls back to the wetsuit).
 */
export function sanitizeLook(
  raw: Partial<AvatarLook> | null | undefined,
  ownedIds?: readonly string[],
): AvatarLook {
  const base = VALKO_LOOK;
  const r = raw ?? {};
  let outfitKey = OUTFIT_BY_KEY.has(r.outfit ?? '')
    ? (r.outfit as string)
    : base.outfit;
  if (ownedIds && !ownsItem(ownedIds, `outfit:${outfitKey}`))
    outfitKey = 'wetsuit';
  const bySlot = new Map<string, string>();
  for (const key of Array.isArray(r.items) ? r.items : []) {
    const acc = ITEM_BY_KEY.get(key);
    if (!acc?.slot) continue;
    if (ownedIds && !ownsItem(ownedIds, acc.id)) continue;
    bySlot.set(acc.slot, key);
  }
  return {
    face: pickId(FACE_SHAPES, r.face, base.face),
    mouth: pickId(MOUTHS, r.mouth, base.mouth),
    skin: hexOr(r.skin, base.skin),
    blush: typeof r.blush === 'boolean' ? r.blush : base.blush,
    eyes: pickId(EYES, r.eyes, base.eyes),
    eyeColor: hexOr(r.eyeColor, base.eyeColor),
    hair: pickId(HAIRSTYLES, r.hair, base.hair),
    hairColor: hexOr(r.hairColor, base.hairColor),
    outfit: outfitKey,
    outfitColor: hexOr(r.outfitColor, base.outfitColor),
    items: Array.from(bySlot.values()),
  };
}

export function sanitizeRoom(
  raw: Partial<RoomStyle> | null | undefined,
): RoomStyle {
  const r = raw ?? {};
  return {
    mode:
      r.mode === 'solid' || r.mode === 'gradient' || r.mode === 'theme'
        ? r.mode
        : DEFAULT_ROOM.mode,
    color: hexOr(r.color, DEFAULT_ROOM.color),
    color2: hexOr(r.color2, DEFAULT_ROOM.color2),
    theme: pickId(ROOM_THEMES, r.theme, DEFAULT_ROOM.theme),
  };
}

/** Equip/unequip an accessory: one per slot, replaces whatever sat there. */
export function toggleAccessory(
  look: AvatarLook,
  key: string,
  on: boolean,
): AvatarLook {
  const acc = ITEM_BY_KEY.get(key);
  if (!acc) return look;
  const rest = look.items.filter((k) => ITEM_BY_KEY.get(k)?.slot !== acc.slot);
  return { ...look, items: on ? [...rest, key] : rest };
}

/**
 * Deterministic random character for a seed (user id, duel nickname…).
 * Only free outfits/items, so it is always a valid look for anyone.
 */
export function lookFromSeed(seed: string | number): AvatarLook {
  const rnd = seededRandom(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(rnd() * list.length)];
  const freeOutfits = OUTFITS.filter((o) => o.price === 0);
  const vividOutfit = OUTFIT_COLORS.filter((c) => c !== '#f4efe6');
  return {
    face: pick(FACE_SHAPES).id,
    mouth: pick(MOUTHS.slice(0, 6)).id,
    skin: pick(SKIN_TONES.slice(0, 8)),
    blush: rnd() > 0.3,
    eyes: pick(EYES.filter((e) => e.id !== 'wink' && e.id !== 'sleepy')).id,
    eyeColor: pick(EYE_COLORS),
    hair: pick(HAIRSTYLES).id,
    hairColor: pick(HAIR_COLORS),
    outfit: pick(freeOutfits).key,
    outfitColor: pick(vividOutfit),
    items: rnd() > 0.6 ? ['cat-ears'] : [],
  };
}

/** Fully random look for the "🎲" button (may use any owned item). */
export function randomLook(ownedIds: readonly string[] = []): AvatarLook {
  const base = lookFromSeed(Math.floor(Math.random() * 2 ** 31));
  const owned = SHOP.filter((s) => ownsItem(ownedIds, s.id));
  const outfits = owned.filter((s) => s.kind === 'outfit');
  let look: AvatarLook = {
    ...base,
    outfit:
      outfits[Math.floor(Math.random() * outfits.length)]?.key ?? base.outfit,
    items: [],
  };
  for (const acc of owned.filter((s) => s.kind === 'item')) {
    if (Math.random() < 0.25) look = toggleAccessory(look, acc.key, true);
  }
  return look;
}
