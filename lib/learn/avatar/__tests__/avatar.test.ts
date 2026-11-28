// Run: npx tsx lib/learn/avatar/__tests__/avatar.test.ts
import assert from 'node:assert/strict';
import {
  hexToHsv,
  hexToRgb,
  hslToHex,
  hsvToHex,
  hsvToRgb,
  isHex,
  mix,
  normalizeHex,
  readableInk,
  rgbToHex,
  rgbToHsv,
  seededRandom,
  shade,
} from '../../color';
import {
  BOTTOMS,
  BUILDS,
  EYES,
  FACE_SHAPES,
  HAIRSTYLES,
  HEIGHTS,
  isEquipped,
  ITEMS,
  LOOK_V2_DEFAULTS,
  lookFromSeed,
  MAX_PET_NAME,
  OUTERS,
  OUTFITS,
  PETS,
  petName,
  randomLook,
  SHOES,
  SHOP,
  sanitizeLook,
  sanitizeRoom,
  setPiece,
  toggleAccessory,
  VALKO_LOOK,
  withItem,
  withoutItem,
} from '../catalog';
import { BOTTOM_SPECS, OUTER_SPECS, SHOE_SPECS, TOPS } from '../body';
import { PET_SPRITES, renderPet } from '../pets';
import { diffRuns, H, toRuns, W } from '../pixels';
import { heightShift, renderLook, resolvePieces, viewBoxFor } from '../render';
import type { AvatarLook } from '../../types';

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
  } catch (e) {
    console.error(`✗ ${name}`);
    throw e;
  }
}

test('normalizeHex / isHex', () => {
  assert.equal(normalizeHex('#ABC'), '#aabbcc');
  assert.equal(normalizeHex('ff8800'), '#ff8800');
  assert.equal(normalizeHex(' #12345 '), null);
  assert.equal(normalizeHex('#gggggg'), null);
  assert.ok(isHex('#fff'));
  assert.ok(!isHex('red'));
});

test('hex ⇄ rgb round trip', () => {
  assert.deepEqual(hexToRgb('#ff8000'), { r: 255, g: 128, b: 0 });
  assert.equal(rgbToHex({ r: 255, g: 128, b: 0 }), '#ff8000');
  assert.equal(rgbToHex({ r: 300, g: -4, b: 12.6 }), '#ff000d'); // clamps + rounds
});

test('rgb ⇄ hsv on primaries and greys', () => {
  assert.deepEqual(rgbToHsv({ r: 255, g: 0, b: 0 }), { h: 0, s: 1, v: 1 });
  assert.equal(Math.round(rgbToHsv({ r: 0, g: 255, b: 0 }).h), 120);
  assert.equal(Math.round(rgbToHsv({ r: 0, g: 0, b: 255 }).h), 240);
  const grey = rgbToHsv({ r: 128, g: 128, b: 128 });
  assert.equal(grey.s, 0);
  assert.deepEqual(hsvToRgb({ h: 60, s: 1, v: 1 }), { r: 255, g: 255, b: 0 });
  assert.deepEqual(hsvToRgb({ h: 720, s: 0, v: 0 }), { r: 0, g: 0, b: 0 });
});

test('hsv round trip on 2000 random colors is exact', () => {
  const rnd = seededRandom(42);
  for (let i = 0; i < 2000; i++) {
    const hex = rgbToHex({ r: rnd() * 255, g: rnd() * 255, b: rnd() * 255 });
    assert.equal(hsvToHex(hexToHsv(hex)), hex);
  }
});

test('hslToHex matches known values', () => {
  assert.equal(hslToHex(0, 1, 0.5), '#ff0000');
  assert.equal(hslToHex(120, 1, 0.25), '#008000');
  assert.equal(hslToHex(0, 0, 1), '#ffffff');
});

test('mix / shade / readableInk', () => {
  assert.equal(mix('#000000', '#ffffff', 0.5), '#808080');
  assert.equal(mix('#123456', '#abcdef', 0), '#123456');
  const base = '#3fa0e0';
  assert.ok(hexToHsv(shade(base, -1)).v < hexToHsv(base).v);
  assert.ok(hexToHsv(shade(base, 1)).v >= hexToHsv(base).v);
  assert.equal(readableInk('#ffffff'), '#0b1b2b');
  assert.equal(readableInk('#101010'), '#ffffff');
});

test('seededRandom is deterministic', () => {
  const a = seededRandom('valko');
  const b = seededRandom('valko');
  for (let i = 0; i < 5; i++) assert.equal(a(), b());
});

test('catalog sizes meet the brief', () => {
  assert.ok(FACE_SHAPES.length >= 5);
  assert.ok(EYES.length >= 8);
  assert.ok(HAIRSTYLES.length >= 10);
  assert.ok(OUTFITS.length >= 10);
  assert.ok(ITEMS.length >= 8);
  for (const key of [
    'snorkel',
    'cat-ears',
    'glasses',
    'beanie',
    'crown',
    'headphones',
  ]) {
    assert.ok(
      ITEMS.some((i) => i.key === key),
      key,
    );
  }
});

test('lookFromSeed is deterministic and valid', () => {
  assert.deepEqual(lookFromSeed('abc'), lookFromSeed('abc'));
  const l = lookFromSeed('xyz');
  assert.deepEqual(sanitizeLook(l, []), l);
});

test('sanitizeLook drops junk and unowned premium items', () => {
  const l = sanitizeLook(
    {
      face: 'cube' as never,
      skin: 'nope',
      items: ['crown', 'cat-ears', 'bogus'],
      outfit: 'astronaut',
    },
    [],
  );
  assert.equal(l.face, VALKO_LOOK.face);
  assert.equal(l.skin, VALKO_LOOK.skin);
  assert.deepEqual(l.items, ['cat-ears']);
  assert.equal(l.outfit, 'wetsuit');
  const owned = sanitizeLook({ items: ['crown'], outfit: 'astronaut' }, [
    'item:crown',
    'outfit:astronaut',
  ]);
  assert.deepEqual(owned.items, ['crown']);
  assert.equal(owned.outfit, 'astronaut');
});

test('one accessory per slot', () => {
  let l = toggleAccessory({ ...VALKO_LOOK, items: [] }, 'beanie', true);
  l = toggleAccessory(l, 'crown', true); // same 'head' slot
  assert.deepEqual(l.items, ['crown']);
  l = toggleAccessory(l, 'glasses', true);
  assert.deepEqual(l.items.sort(), ['crown', 'glasses']);
  assert.deepEqual(toggleAccessory(l, 'crown', false).items, ['glasses']);
});

test('sanitizeRoom defaults', () => {
  const r = sanitizeRoom({ mode: 'weird' as never, color: '#ABC' });
  assert.equal(r.mode, 'theme');
  assert.equal(r.color, '#aabbcc');
});

test('every option renders an outlined, in-bounds sprite', () => {
  const looks = [
    ...HAIRSTYLES.map((h) => ({ ...VALKO_LOOK, hair: h.id })),
    ...OUTFITS.map((o) => ({ ...VALKO_LOOK, outfit: o.key })),
    ...ITEMS.map((i) => ({ ...VALKO_LOOK, items: [i.key] })),
    ...EYES.map((e) => ({ ...VALKO_LOOK, eyes: e.id })),
    ...FACE_SHAPES.map((f) => ({ ...VALKO_LOOK, face: f.id })),
  ];
  for (const look of looks) {
    const cv = renderLook(look);
    assert.equal(cv.px.length, W * H);
    const filled = cv.px.filter(Boolean).length;
    assert.ok(filled > 350, `${JSON.stringify(look)} too empty: ${filled}`);
    assert.ok(cv.tag.includes('outline'));
    const runs = toRuns(cv.px);
    assert.equal(
      runs.reduce((s, r) => s + r.w, 0),
      filled,
    );
  }
});

test('blink only changes eye pixels', () => {
  const open = renderLook(VALKO_LOOK, 'open');
  const closed = renderLook({ ...VALKO_LOOK, eyes: 'sparkle' }, 'closed');
  const diff = diffRuns(
    renderLook({ ...VALKO_LOOK, eyes: 'sparkle' }).px,
    closed.px,
  );
  assert.ok(diff.length > 0);
  const dy = heightShift(VALKO_LOOK);
  for (const r of diff)
    assert.ok(r.y >= 12 + dy && r.y <= 17 + dy, `blink pixel at row ${r.y}`);
  assert.ok(open.px.some(Boolean));
});

/* ---------------- avatar-v2 ---------------- */

/**
 * Only the outline may sit on the canvas edge; any other pixel there means
 * the sprite (and its outline) got clipped.
 */
function assertInBounds(look: AvatarLook, what: string) {
  const cv = renderLook(look);
  const inner = (x: number, y: number) =>
    cv.get(x, y) !== null && cv.tagAt(x, y) !== 'outline';
  for (let y = 0; y < H; y++) {
    assert.ok(!inner(0, y), `${what}: clipped at the left, row ${y}`);
    assert.ok(!inner(W - 1, y), `${what}: clipped at the right, row ${y}`);
  }
  for (let x = 0; x < W; x++) {
    assert.ok(!inner(x, H - 1), `${what}: clipped at the bottom`);
    // hats may poke out of the top only on purpose (spiky hair tips)
    assert.ok(!inner(x, 0) || look.hair === 'spiky', `${what}: clipped at the top`);
  }
  return cv;
}

const v2 = sanitizeLook({ ...VALKO_LOOK, outfit: 'tee', items: [] });

test('avatar-v2 catalog sizes meet the brief', () => {
  assert.ok(BUILDS.length >= 4);
  assert.deepEqual(
    HEIGHTS.map((h) => h.id),
    ['short', 'regular', 'tall'],
  );
  assert.ok(OUTFITS.length >= 12 + 15, `tops: ${OUTFITS.length}`);
  assert.ok(BOTTOMS.length >= 8);
  assert.ok(SHOES.length >= 8);
  assert.ok(OUTERS.length >= 3);
  assert.ok(PETS.length >= 8);
  for (const kind of ['outfit', 'bottom', 'shoes', 'outer'] as const) {
    const list = SHOP.filter((s) => s.kind === kind);
    assert.ok(list.some((s) => s.price === 0), `${kind} has free starters`);
    assert.ok(list.some((s) => s.price > 0), `${kind} has shop items`);
  }
  assert.ok(PETS.every((p) => p.price > 0), 'pets cost coins');
  assert.ok(new Set(PETS.map((p) => p.price)).size >= 5, 'pet prices tiered');
  assert.equal(new Set(SHOP.map((s) => s.id)).size, SHOP.length, 'unique ids');
});

test('every catalog piece has a painter / sprite', () => {
  for (const o of OUTFITS) assert.ok(TOPS[o.key], `top ${o.key}`);
  for (const b of BOTTOMS) assert.ok(BOTTOM_SPECS[b.key], `bottom ${b.key}`);
  for (const s of SHOES) assert.ok(SHOE_SPECS[s.key], `shoes ${s.key}`);
  for (const o of OUTERS) assert.ok(OUTER_SPECS[o.key], `outer ${o.key}`);
  for (const p of PETS) assert.ok(PET_SPRITES[p.key], `pet ${p.key}`);
});

test('every top renders in bounds on every build × height', () => {
  for (const b of BUILDS)
    for (const h of HEIGHTS)
      for (const o of OUTFITS) {
        const look = { ...v2, build: b.id, height: h.id, outfit: o.key };
        const cv = assertInBounds(look, `${o.key}/${b.id}/${h.id}`);
        assert.ok(cv.px.filter(Boolean).length > 350);
      }
});

test('every bottom, shoe and layer renders in bounds on every build', () => {
  for (const b of BUILDS) {
    for (const h of HEIGHTS) {
      const base = { ...v2, build: b.id, height: h.id };
      for (const p of BOTTOMS)
        assertInBounds({ ...base, outfit: 'tank', bottom: p.key }, `${p.key}/${b.id}`);
      for (const p of SHOES)
        assertInBounds({ ...base, outfit: 'tee', shoes: p.key }, `${p.key}/${b.id}`);
      for (const p of OUTERS)
        for (const top of ['tee', 'dress', 'puffer', 'astronaut'])
          assertInBounds({ ...base, outfit: top, outer: p.key }, `${p.key}/${top}/${b.id}`);
    }
  }
});

test('pieces change the picture, colors tint them', () => {
  const px = (l: AvatarLook) => renderLook(l).px.join();
  const tank = { ...v2, outfit: 'tank' };
  const jeans = px({ ...tank, bottom: 'jeans', bottomColor: '#4a6fa5' });
  assert.notEqual(jeans, px({ ...tank, bottom: 'jeans', bottomColor: '#e0566e' }));
  assert.notEqual(jeans, px({ ...tank, bottom: 'skirt', bottomColor: '#4a6fa5' }));
  const boots = px({ ...v2, shoes: 'boots', shoesColor: '#7a4f30' });
  assert.notEqual(boots, px({ ...v2, shoes: 'boots', shoesColor: '#ffd166' }));
  const cape = px({ ...v2, outer: 'cape', outerColor: '#c0392b' });
  assert.notEqual(cape, px(v2));
  assert.notEqual(cape, px({ ...v2, outer: 'cape', outerColor: '#3fbf6f' }));
});

test('builds and heights change the silhouette; feet stay on one row', () => {
  const width = (l: AvatarLook) => {
    const cv = renderLook(l);
    let min = W;
    let max = 0;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (cv.get(x, y) && y > 28) {
          min = Math.min(min, x);
          max = Math.max(max, x);
        }
    return max - min;
  };
  const w = Object.fromEntries(BUILDS.map((b) => [b.id, width({ ...v2, build: b.id })]));
  assert.ok(w.slim < w.regular, 'slim is narrower');
  assert.ok(w.chubby > w.regular, 'chubby is wider');
  assert.ok(w.muscular > w.regular && w.athletic > w.regular, 'athletic is broader');
  const lowest = (l: AvatarLook) => {
    const cv = renderLook(l);
    for (let y = H - 1; y >= 0; y--)
      for (let x = 0; x < W; x++) if (cv.get(x, y)) return y;
    return -1;
  };
  const topmost = (l: AvatarLook) => {
    const cv = renderLook(l);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) if (cv.get(x, y)) return y;
    return -1;
  };
  const feet = HEIGHTS.map((h) => lowest({ ...v2, height: h.id }));
  assert.equal(new Set(feet).size, 1, `feet rows ${feet}`);
  const tops = HEIGHTS.map((h) => topmost({ ...v2, height: h.id }));
  assert.ok(tops[0] > tops[1] && tops[1] > tops[2], `head rows ${tops}`);
  // the head crop follows the head
  for (const h of HEIGHTS) {
    const [, vy] = viewBoxFor({ height: h.id }, 'head');
    assert.equal(vy, heightShift({ height: h.id }) - 1);
  }
});

test('athletic builds show muscle shading on fitted tops', () => {
  const plain = renderLook({ ...v2, outfit: 'wetsuit', build: 'athletic' });
  const reshapedOnly = renderLook({ ...v2, outfit: 'hoodie', build: 'athletic' });
  const colors = (cv: typeof plain) => new Set(cv.px.filter(Boolean)).size;
  assert.ok(colors(plain) > 0 && colors(reshapedOnly) > 0);
  const wet = renderLook({ ...v2, outfit: 'wetsuit' });
  assert.ok(colors(plain) > colors(wet), 'abs/pec shades add colors');
});

test('one-piece tops hide bottoms, the box hides every layer', () => {
  assert.equal(resolvePieces({ ...v2, outfit: 'dress', bottom: 'jeans' }).bottom, undefined);
  assert.deepEqual(resolvePieces({ ...v2, outfit: 'tee', bottom: 'jeans', bottomColor: '#123456' }).bottom, ['jeans', '#123456']);
  const box = resolvePieces({ ...v2, outfit: 'box', bottom: 'jeans', shoes: 'boots', outer: 'cape' });
  assert.deepEqual(box, { bottom: undefined, shoes: undefined, outer: undefined });
  // 'auto' uses the top's own default pieces
  assert.equal(resolvePieces({ ...v2, outfit: 'tank' }).bottom?.[0], 'shorts');
});

test('sanitizeLook: old looks get v2 defaults; unowned pieces/pets dropped', () => {
  const old = {
    face: 'round',
    mouth: 'cat',
    skin: '#fcd5b5',
    blush: true,
    eyes: 'happy',
    eyeColor: '#3a2230',
    hair: 'messy',
    hairColor: '#8f1d2c',
    outfit: 'tee',
    outfitColor: '#123456',
    items: [],
  } as AvatarLook;
  const l = sanitizeLook(old);
  for (const [k, v] of Object.entries(LOOK_V2_DEFAULTS))
    assert.deepEqual(l[k as keyof AvatarLook], v, k);
  assert.equal(l.outfit, 'tee');
  const junk = sanitizeLook({
    ...old,
    build: 'giant' as never,
    height: 'huge' as never,
    bottom: 'nope',
    shoes: 'rocket',
    outer: 'cape',
    pet: 'dragon',
    bottomColor: 'blue',
    petNames: { dragon: ' Sparky<b> ', bogus: 'x', cat: '' },
  }, []);
  assert.equal(junk.build, 'regular');
  assert.equal(junk.height, 'regular');
  assert.equal(junk.bottom, 'auto');
  assert.equal(junk.shoes, 'auto');
  assert.equal(junk.outer, 'none');
  assert.equal(junk.pet, 'none');
  assert.equal(junk.bottomColor, LOOK_V2_DEFAULTS.bottomColor);
  assert.deepEqual(junk.petNames, { dragon: 'Sparkyb' });
  const owned = sanitizeLook(
    { ...old, shoes: 'rocket', outer: 'cape', pet: 'dragon', bottom: 'jeans' },
    ['shoes:rocket', 'outer:cape', 'pet:dragon'],
  );
  assert.equal(owned.shoes, 'rocket');
  assert.equal(owned.outer, 'cape');
  assert.equal(owned.pet, 'dragon');
  assert.equal(owned.bottom, 'jeans'); // free starter
  assert.equal(
    sanitizeLook({ ...old, petNames: { cat: 'x'.repeat(40) } }).petNames?.cat
      ?.length,
    MAX_PET_NAME,
  );
});

test('equip helpers: one pet at a time, pieces fall back to auto/none', () => {
  let l = withItem(v2, PETS[0]);
  assert.equal(l.pet, PETS[0].key);
  l = withItem(l, PETS[1]);
  assert.equal(l.pet, PETS[1].key);
  assert.ok(isEquipped(l, PETS[1]) && !isEquipped(l, PETS[0]));
  assert.equal(withoutItem(l, PETS[1]).pet, 'none');
  assert.equal(setPiece(v2, 'bottom', 'cargo', true).bottom, 'cargo');
  assert.equal(setPiece(v2, 'shoes', 'boots', false).shoes, 'auto');
  assert.equal(withoutItem(withItem(v2, OUTERS[0]), OUTERS[0]).outer, 'none');
  assert.equal(petName({ ...v2, pet: 'cat' }), 'Kitty');
  assert.equal(petName({ ...v2, pet: 'cat', petNames: { cat: 'Mochi' } }), 'Mochi');
  assert.equal(petName(v2), '');
});

test('lookFromSeed / randomLook stay valid with v2 fields', () => {
  for (let i = 0; i < 30; i++) {
    const seeded = lookFromSeed(`seed-${i}`);
    assert.deepEqual(sanitizeLook(seeded, []), seeded);
    const r = randomLook(SHOP.map((s) => s.id));
    assert.deepEqual(sanitizeLook(r, SHOP.map((s) => s.id)), r);
    assertInBounds(r, `random ${i}`);
  }
});

test('pets: two frames, a blink, consistent sprite widths', () => {
  for (const p of PETS) {
    const spec = PET_SPRITES[p.key];
    const widths = new Set(
      [...spec.rows, ...Object.values(spec.wiggle)].map((r) => r.length),
    );
    assert.equal(widths.size, 1, `${p.key} rows differ in width`);
    const a = renderPet(p.key, 0);
    const b = renderPet(p.key, 1);
    const closed = renderPet(p.key, 0, true);
    assert.ok(a && b && closed);
    assert.equal(a.px.length, a.w * a.h);
    assert.ok(a.px.filter(Boolean).length > 60, `${p.key} too small`);
    assert.notDeepEqual(a.px, b.px, `${p.key} wiggle frame`);
    const blink = diffRuns(a.px, closed.px, a.w, a.h);
    assert.ok(blink.length > 0, `${p.key} blinks`);
    // outline ring: the border rows/cols carry no body pixels
    for (let x = 0; x < a.w; x++) {
      const top = a.px[x];
      assert.ok(!top || top !== PET_SPRITES[p.key].colors.b);
    }
  }
  assert.equal(renderPet('nope'), null);
});

console.log(`avatar/color: ${passed} tests passed`);
