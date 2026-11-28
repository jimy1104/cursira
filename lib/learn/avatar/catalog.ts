// Client-safe catalog for the pixel character: every face/eye/hair/outfit/
// accessory id, shop prices and look validation. The server imports this to
// validate POST /api/progress/profile, the UI imports it to build the sheets.
import { isHex, normalizeHex, seededRandom } from '../color';
import type {
  AvatarItemSlot,
  AvatarLook,
  BodyBuild,
  BodyHeight,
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

export const BUILDS: Option<BodyBuild>[] = [
  { id: 'slim', label: 'Slim' },
  { id: 'regular', label: 'Classic' },
  { id: 'athletic', label: 'Athletic' },
  { id: 'muscular', label: 'Muscular' },
  { id: 'chubby', label: 'Cuddly' },
];

export const HEIGHTS: Option<BodyHeight>[] = [
  { id: 'short', label: 'Short' },
  { id: 'regular', label: 'Medium' },
  { id: 'tall', label: 'Tall' },
];

export const BOTTOM_COLORS: string[] = [
  '#4a6fa5',
  '#2b2d42',
  '#7a8450',
  '#c9a77c',
  '#e0566e',
  '#2ed3c6',
  '#7c5cff',
  '#f4efe6',
  '#3d3849',
  '#ffb020',
];

export const SHOE_COLORS: string[] = [
  '#ffffff',
  '#e44d5f',
  '#2b2d42',
  '#7a4f30',
  '#ffd166',
  '#4f8cff',
  '#36c48f',
  '#ff8fbf',
];

export type ShopKind = 'outfit' | 'item' | 'bottom' | 'shoes' | 'outer' | 'pet';

export interface ShopItem {
  /** "<kind>:<key>", e.g. "outfit:sailor", "item:crown", "pet:axolotl". */
  id: string;
  kind: ShopKind;
  key: string; // the id stored in AvatarLook.outfit / items / bottom / …
  label: string;
  price: number; // 0 = free starter
  slot?: AvatarItemSlot;
  blurb: string;
  /** Tops that cover the legs too: separate bottoms are hidden under them. */
  onePiece?: boolean;
  /** Covers the whole body (Valko's box): no bottoms, shoes or layers. */
  noLayers?: boolean;
}

/** Sentinels for "no separate piece" in AvatarLook. */
export const AUTO = 'auto';
export const NONE = 'none';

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

const onePiece = (o: ShopItem): ShopItem => ({ ...o, onePiece: true });
const piece = (
  kind: 'bottom' | 'shoes' | 'outer' | 'pet',
  key: string,
  label: string,
  price: number,
  blurb: string,
): ShopItem => ({ id: `${kind}:${key}`, kind, key, label, price, blurb });

/** Tops / full outfits (AvatarLook.outfit, tinted by outfitColor). */
export const OUTFITS: ShopItem[] = [
  {
    ...outfit('box', "Valko's box", 0, 'The original. Cozy, cardboard, iconic.'),
    onePiece: true,
    noLayers: true,
  },
  outfit('wetsuit', 'Wetsuit', 0, 'Ready for the reef.'),
  outfit('hoodie', 'Hoodie', 0, 'Big pocket, bigger comfort.'),
  outfit('tee', 'Tee & jeans', 0, 'The classic.'),
  outfit('tank', 'Tank top', 0, 'Arms out, sun out.'),
  outfit('stripes', 'Striped tee', 0, 'Breton stripes, sea-breeze style.'),
  outfit('sailor', 'Sailor top', 60, 'Crisp collar, tiny red bow.'),
  onePiece(outfit('overalls', 'Overalls', 70, 'Gardening-core.')),
  outfit('rashguard', 'Rash guard', 50, 'Surf-ready, sun-proof.'),
  outfit('polo', 'Polo shirt', 55, 'Two buttons of seriousness.'),
  outfit('jersey', 'Team jersey', 75, 'Number 10, obviously.'),
  outfit('flannel', 'Flannel shirt', 85, 'Plaid for cozy debugging.'),
  outfit('sweater', 'Snowflake sweater', 90, 'Knitted by a grandma octopus.'),
  outfit('turtleneck', 'Turtleneck', 95, 'Very philosopher. Much think.'),
  outfit('pajamas', 'Star pajamas', 80, 'For late-night study dives.'),
  outfit('lifeguard', 'Lifeguard tee', 100, 'On duty at the reef.'),
  onePiece(outfit('dress', 'Sundress', 110, 'Twirls when you jump.')),
  outfit('karate', 'Karate gi', 120, 'Black belt in studying.'),
  outfit('chef', 'Chef coat', 130, 'Cooks up great answers.'),
  outfit('puffer', 'Puffer jacket', 140, 'Fluffy fur collar.'),
  outfit('pirate', 'Pirate shirt', 160, 'Arr, treasure is knowledge.'),
  onePiece(outfit('yukata', 'Yukata', 180, 'Festival-night vibes.')),
  outfit('tux', 'Tuxedo', 220, 'For graduation day.'),
  outfit('scales', 'Mer-scale top', 240, 'Shimmers like a fish.'),
  onePiece(outfit('hero', 'Hero suit', 280, 'Emblem on the chest, courage inside.')),
  outfit('knight', 'Knight armor', 300, 'Shiny, clanky, brave.'),
  onePiece(
    outfit('astronaut', 'Astronaut suit', 320, 'From the abyss to the stars.'),
  ),
];

/** Separate bottoms (AvatarLook.bottom, tinted by bottomColor). */
export const BOTTOMS: ShopItem[] = [
  piece('bottom', 'jeans', 'Jeans', 0, 'Blue, sturdy, timeless.'),
  piece('bottom', 'shorts', 'Shorts', 0, 'Knees out for summer.'),
  piece('bottom', 'skirt', 'Skirt', 0, 'Pleats that swish.'),
  piece('bottom', 'leggings', 'Leggings', 30, 'Stretchy and comfy.'),
  piece('bottom', 'wetlegs', 'Wetsuit legs', 30, 'Neoprene from hip to ankle.'),
  piece('bottom', 'joggers', 'Joggers', 35, 'Cuffed sweatpants.'),
  piece('bottom', 'cargo', 'Cargo pants', 45, 'Pockets for every snack.'),
  piece('bottom', 'boardshorts', 'Board shorts', 50, 'Hibiscus print.'),
  piece('bottom', 'tutu', 'Tutu', 70, 'Fluffy tulle, big twirl.'),
  piece('bottom', 'mermaid', 'Mermaid tail', 250, 'Scales and a fin – no shoes needed.'),
];

/** Shoes (AvatarLook.shoes, tinted by shoesColor). */
export const SHOES: ShopItem[] = [
  piece('shoes', 'sneakers', 'Sneakers', 0, 'White soles, fast feet.'),
  piece('shoes', 'sandals', 'Sandals', 0, 'Beach-day ready.'),
  piece('shoes', 'boots', 'Ankle boots', 0, 'Stomp-proof.'),
  piece('shoes', 'flippers', 'Flippers', 30, 'Swim twice as fast.'),
  piece('shoes', 'rainboots', 'Rain boots', 40, 'Puddles fear you.'),
  piece('shoes', 'ballet', 'Ballet flats', 45, 'With a tiny bow.'),
  piece('shoes', 'hightops', 'High-tops', 60, 'Laced up to the ankle.'),
  piece('shoes', 'slippers', 'Bunny slippers', 80, 'Floppy ears included.'),
  piece('shoes', 'skates', 'Roller skates', 120, 'Wheee!'),
  piece('shoes', 'rocket', 'Rocket boots', 260, 'Tiny flames, big speed.'),
];

/** Outerwear layered over any top (AvatarLook.outer, tinted by outerColor). */
export const OUTERS: ShopItem[] = [
  piece('outer', 'ziphoodie', 'Zip hoodie', 0, 'Open, cozy, hood down.'),
  piece('outer', 'cardigan', 'Cardigan', 50, 'Buttons and soft knit.'),
  piece('outer', 'vest', 'Puffy vest', 60, 'Warm core, free arms.'),
  piece('outer', 'denim', 'Denim jacket', 70, 'Rolled sleeves optional.'),
  piece('outer', 'labcoat', 'Lab coat', 90, 'Science mode on.'),
  piece('outer', 'varsity', 'Varsity jacket', 110, 'Cream sleeves, big letter.'),
  piece('outer', 'cape', 'Hero cape', 150, 'Flutters when you level up.'),
  piece('outer', 'cloak', 'Wizard cloak', 200, 'Starry and mysterious.'),
  piece('outer', 'wings', 'Fairy wings', 280, 'Not for flying. Probably.'),
];

/** Companion pets: bought with coins, one equipped at a time. */
export const PETS: ShopItem[] = [
  piece('pet', 'crab', 'Crab', 80, 'Sideways hugs only.'),
  piece('pet', 'puffer', 'Pufferfish', 100, 'Puffs up when proud.'),
  piece('pet', 'octopus', 'Baby octopus', 120, 'Eight arms to cheer you on.'),
  piece('pet', 'jelly', 'Jellyfish', 140, 'Glows, floats, never stings.'),
  piece('pet', 'axolotl', 'Axolotl', 150, 'Always smiling.'),
  piece('pet', 'turtle', 'Sea turtle', 180, 'Slow and steady wins.'),
  piece('pet', 'cat', 'Kitty', 200, "Valko's little cousin."),
  piece('pet', 'seahorse', 'Seahorse', 220, 'Tiny, curly, loyal.'),
  piece('pet', 'narwhal', 'Narwhal', 300, 'Unicorn of the sea.'),
  piece('pet', 'dragon', 'Little dragon', 400, 'Breathes sparkles, not fire.'),
];

export const MAX_PET_NAME = 16;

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

export const SHOP: ShopItem[] = [
  ...OUTFITS,
  ...BOTTOMS,
  ...SHOES,
  ...OUTERS,
  ...ITEMS,
  ...PETS,
];
const SHOP_BY_ID = new Map(SHOP.map((s) => [s.id, s]));
const ITEM_BY_KEY = new Map(ITEMS.map((s) => [s.key, s]));
const OUTFIT_BY_KEY = new Map(OUTFITS.map((s) => [s.key, s]));
const BY_KIND: Record<ShopKind, Map<string, ShopItem>> = {
  outfit: OUTFIT_BY_KEY,
  item: ITEM_BY_KEY,
  bottom: new Map(BOTTOMS.map((s) => [s.key, s])),
  shoes: new Map(SHOES.map((s) => [s.key, s])),
  outer: new Map(OUTERS.map((s) => [s.key, s])),
  pet: new Map(PETS.map((s) => [s.key, s])),
};

export const getShopItem = (id: string) => SHOP_BY_ID.get(id);
export const getAccessory = (key: string) => ITEM_BY_KEY.get(key);
export const getOutfit = (key: string) => OUTFIT_BY_KEY.get(key);
export const getPiece = (kind: ShopKind, key: string | undefined) =>
  key ? BY_KIND[kind].get(key) : undefined;

/** Which AvatarLook field a shop kind lives in, and its "empty" value. */
export const KIND_FIELD = {
  bottom: { field: 'bottom', empty: AUTO },
  shoes: { field: 'shoes', empty: AUTO },
  outer: { field: 'outer', empty: NONE },
  pet: { field: 'pet', empty: NONE },
} as const;

/** Free starter items are always owned. */
export function ownsItem(ownedIds: readonly string[], id: string): boolean {
  const s = SHOP_BY_ID.get(id);
  if (!s) return false;
  return s.price === 0 || ownedIds.includes(id);
}

/** avatar-v2 fields every sanitized look carries. */
export const LOOK_V2_DEFAULTS = {
  build: 'regular',
  height: 'regular',
  bottom: AUTO,
  bottomColor: '#4a6fa5',
  shoes: AUTO,
  shoesColor: '#ffffff',
  outer: NONE,
  outerColor: '#c0392b',
  pet: NONE,
  petNames: {},
} satisfies Partial<AvatarLook>;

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
  ...LOOK_V2_DEFAULTS,
  petNames: {},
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
  const d = LOOK_V2_DEFAULTS;
  /** A separate piece: known + owned, else its "empty" sentinel. */
  const pieceOr = (kind: keyof typeof KIND_FIELD, key: unknown) => {
    const empty = KIND_FIELD[kind].empty;
    if (typeof key !== 'string') return empty;
    const p = getPiece(kind, key);
    if (!p) return empty;
    if (ownedIds && !ownsItem(ownedIds, p.id)) return empty;
    return key;
  };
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
    build: pickId(BUILDS, r.build, d.build),
    height: pickId(HEIGHTS, r.height, d.height),
    bottom: pieceOr('bottom', r.bottom),
    bottomColor: hexOr(r.bottomColor, d.bottomColor),
    shoes: pieceOr('shoes', r.shoes),
    shoesColor: hexOr(r.shoesColor, d.shoesColor),
    outer: pieceOr('outer', r.outer),
    outerColor: hexOr(r.outerColor, d.outerColor),
    pet: pieceOr('pet', r.pet),
    petNames: sanitizePetNames(r.petNames),
  };
}

/** Pet names: known pets only, printable, trimmed, ≤ MAX_PET_NAME chars. */
export function cleanPetName(name: unknown): string {
  if (typeof name !== 'string') return '';
  const visible = Array.from(name)
    .filter((ch) => {
      const code = ch.codePointAt(0) ?? 0;
      return code >= 32 && code !== 127 && ch !== '<' && ch !== '>';
    })
    .join('');
  return Array.from(visible.replace(/\s+/g, ' ').trim())
    .slice(0, MAX_PET_NAME)
    .join('');
}

export function sanitizePetNames(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!BY_KIND.pet.has(key)) continue;
    const name = cleanPetName(value);
    if (name) out[key] = name;
  }
  return out;
}

/** The pet's display name: what the learner typed, else its shop label. */
export function petName(look: AvatarLook, key = look.pet): string {
  if (!key || key === NONE) return '';
  return look.petNames?.[key] || getPiece('pet', key)?.label || key;
}

/** Equip/unequip a separate piece (bottom, shoes, outer layer, pet). */
export function setPiece(
  look: AvatarLook,
  kind: keyof typeof KIND_FIELD,
  key: string,
  on: boolean,
): AvatarLook {
  const { field, empty } = KIND_FIELD[kind];
  return { ...look, [field]: on ? key : empty };
}

/** Is a shop item currently worn / equipped in `look`? */
export function isEquipped(look: AvatarLook, item: ShopItem): boolean {
  if (item.kind === 'outfit') return look.outfit === item.key;
  if (item.kind === 'item') return look.items.includes(item.key);
  return look[KIND_FIELD[item.kind].field] === item.key;
}

/** The look with a shop item put on (preview, equip). */
export function withItem(look: AvatarLook, item: ShopItem): AvatarLook {
  if (item.kind === 'outfit') return { ...look, outfit: item.key };
  if (item.kind === 'item') return toggleAccessory(look, item.key, true);
  return setPiece(look, item.kind, item.key, true);
}

/** The look with a shop item taken off (tops can't be removed). */
export function withoutItem(look: AvatarLook, item: ShopItem): AvatarLook {
  if (item.kind === 'outfit') return look;
  if (item.kind === 'item') return toggleAccessory(look, item.key, false);
  return setPiece(look, item.kind, item.key, false);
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
    // avatar-v2 picks come last so older seeds keep their face/hair/outfit
    ...LOOK_V2_DEFAULTS,
    build: pick(BUILDS).id,
    height: pick(HEIGHTS).id,
    bottomColor: pick(BOTTOM_COLORS),
    shoesColor: pick(SHOE_COLORS),
    petNames: {},
  };
}

/** Fully random look for the "🎲" button (may use any owned item). */
export function randomLook(ownedIds: readonly string[] = []): AvatarLook {
  const base = lookFromSeed(Math.floor(Math.random() * 2 ** 31));
  const owned = SHOP.filter((s) => ownsItem(ownedIds, s.id));
  const outfits = owned.filter((s) => s.kind === 'outfit');
  const any = <T>(list: readonly T[]) =>
    list[Math.floor(Math.random() * list.length)];
  let look: AvatarLook = {
    ...base,
    outfit: any(outfits)?.key ?? base.outfit,
    items: [],
  };
  for (const acc of owned.filter((s) => s.kind === 'item')) {
    if (Math.random() < 0.25) look = toggleAccessory(look, acc.key, true);
  }
  for (const kind of ['bottom', 'shoes', 'outer'] as const) {
    const pieces = owned.filter((s) => s.kind === kind);
    if (pieces.length && Math.random() < (kind === 'outer' ? 0.3 : 0.6))
      look = setPiece(look, kind, any(pieces).key, true);
  }
  look.outerColor = any(OUTFIT_COLORS);
  return look;
}
