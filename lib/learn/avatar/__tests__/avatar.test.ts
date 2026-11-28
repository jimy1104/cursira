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
  EYES,
  FACE_SHAPES,
  HAIRSTYLES,
  ITEMS,
  lookFromSeed,
  OUTFITS,
  sanitizeLook,
  sanitizeRoom,
  toggleAccessory,
  VALKO_LOOK,
} from '../catalog';
import { diffRuns, H, toRuns, W } from '../pixels';
import { renderLook } from '../render';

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
  for (const r of diff)
    assert.ok(r.y >= 12 && r.y <= 17, `blink pixel at row ${r.y}`);
  assert.ok(open.px.some(Boolean));
});

console.log(`avatar/color: ${passed} tests passed`);
