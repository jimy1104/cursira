// Run: npx tsx lib/learn/progress/__tests__/economy.test.ts
import assert from 'node:assert/strict';
import { VALKO_LOOK } from '../../avatar/catalog';
import {
  ANSWER_CAP_PER_SKILL_PER_DAY,
  buyItem,
  cleanName,
  COINS_PER_ANSWER,
  COINS_PER_SKILL,
  equipItem,
  levelFromXp,
  pushRecent,
  rewardAnswer,
  rewardComplete,
  streakBonus,
  updateProfile,
  XP_PER_SKILL,
} from '../economy';
import {
  completeSkill,
  emptyProgress,
  equipMedals,
  normalize,
  RewardError,
  toPublic,
} from '../logic';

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

const day1 = new Date('2026-03-01T10:00:00Z');
const day2 = new Date('2026-03-02T10:00:00Z');
const rich = (coins: number) => ({ ...emptyProgress('u'), coins });

test('levels: 100, 150, 200… XP per level', () => {
  assert.deepEqual(levelFromXp(0), { level: 1, xpInto: 0, xpNeeded: 100 });
  assert.deepEqual(levelFromXp(99), { level: 1, xpInto: 99, xpNeeded: 100 });
  assert.deepEqual(levelFromXp(100), { level: 2, xpInto: 0, xpNeeded: 150 });
  assert.deepEqual(levelFromXp(250), { level: 3, xpInto: 0, xpNeeded: 200 });
  assert.equal(levelFromXp(-5).level, 1);
});

test('streak bonus: 0 on day one, +10/day, capped at +60', () => {
  assert.equal(streakBonus(0), 0);
  assert.equal(streakBonus(1), 0);
  assert.equal(streakBonus(2), 10);
  assert.equal(streakBonus(7), 60);
  assert.equal(streakBonus(30), 60);
});

test('correct answer: +5 coins +10 XP, capped per skill per day', () => {
  let r = emptyProgress('u');
  for (let i = 0; i < ANSWER_CAP_PER_SKILL_PER_DAY + 5; i++)
    r = rewardAnswer(r, 'cpr', day1).record;
  assert.equal(r.coins, ANSWER_CAP_PER_SKILL_PER_DAY * COINS_PER_ANSWER);
  const other = rewardAnswer(r, 'python', day1);
  assert.equal(other.grant.coins, COINS_PER_ANSWER);
  const tomorrow = rewardAnswer(r, 'cpr', day2);
  assert.equal(tomorrow.grant.coins, COINS_PER_ANSWER);
});

test('completing a skill pays once, with streak bonus and level up', () => {
  const first = rewardComplete(emptyProgress('u'), 'cpr', day1);
  assert.equal(first.grant.coins, COINS_PER_SKILL);
  assert.equal(first.grant.xp, XP_PER_SKILL);
  assert.equal(first.grant.levelBefore, 1);
  assert.equal(first.grant.levelAfter, 2);
  const again = rewardComplete(first.record, 'cpr', day1);
  assert.equal(again.grant.coins, 0);
  assert.equal(again.record.coins, COINS_PER_SKILL);
  const nextDay = rewardComplete(first.record, 'python', day2);
  assert.equal(nextDay.record.streakDays, 2);
  assert.equal(nextDay.grant.streakBonus, 10);
  assert.equal(nextDay.grant.coins, COINS_PER_SKILL + 10);
});

test('completeSkill then rewardComplete stays consistent with the streak', () => {
  const { record } = completeSkill(
    emptyProgress('u'),
    { skillSlug: 'cpr', attempts: [] },
    day1,
  );
  const paid = rewardComplete(record, 'cpr', day1);
  assert.equal(paid.record.streakDays, 1);
  assert.equal(paid.record.coins, COINS_PER_SKILL);
});

test('buy: deducts, owns, rejects duplicates/poverty/unknown', () => {
  const r = buyItem(rich(100), 'item:glasses');
  assert.equal(r.coins, 50);
  assert.ok(r.ownedItemIds.includes('item:glasses'));
  assert.throws(() => buyItem(r, 'item:glasses'), RewardError);
  assert.throws(() => buyItem(rich(10), 'item:crown'), /more coins/);
  assert.throws(() => buyItem(rich(999), 'item:nope'), RewardError);
  assert.throws(() => buyItem(rich(999), 'item:cat-ears'), /already own/); // free starter
});

test('equip: needs ownership; outfits fall back to the wetsuit', () => {
  assert.throws(() => equipItem(rich(0), 'item:crown', true), /Buy it first/);
  let r = buyItem(rich(500), 'item:crown');
  r = equipItem(r, 'item:crown', true);
  assert.ok(r.avatar.look?.items.includes('crown'));
  r = equipItem(r, 'item:crown', false);
  assert.ok(!r.avatar.look?.items.includes('crown'));
  r = equipItem(buyItem(r, 'outfit:sailor'), 'outfit:sailor', true);
  assert.equal(r.avatar.look?.outfit, 'sailor');
  assert.equal(
    equipItem(r, 'outfit:sailor', false).avatar.look?.outfit,
    'wetsuit',
  );
});

test('updateProfile: name, look ownership, room, recents', () => {
  let r = updateProfile(emptyProgress('u'), {
    displayName: '  Ana\u0007  <b>María  ',
    look: { ...VALKO_LOOK, hairColor: '#ABCDEF' },
    room: { mode: 'gradient', color: '#ff0000' },
    recentColors: ['#fff', '#FFFFFF', 'nope', '#123456'],
  });
  assert.equal(r.displayName, 'Ana bMaría');
  assert.equal(r.avatar.look?.hairColor, '#abcdef');
  assert.equal(r.room?.mode, 'gradient');
  assert.equal(r.room?.color, '#ff0000');
  assert.deepEqual(r.recentColors, ['#ffffff', '#123456']);
  assert.throws(
    () => updateProfile(r, { look: { items: ['crown'] } }),
    /isn't yours/,
  );
  r = updateProfile(r, { displayName: '   ' });
  assert.equal(r.displayName, undefined);
});

test('avatar-v2: buy + equip a pet, one at a time, remove → none', () => {
  assert.throws(() => equipItem(rich(0), 'pet:axolotl', true), /Buy it first/);
  assert.throws(() => buyItem(rich(100), 'pet:axolotl'), /more coins/);
  let r = buyItem(rich(1000), 'pet:axolotl');
  assert.equal(r.coins, 850);
  r = equipItem(r, 'pet:axolotl', true);
  assert.equal(r.avatar.look?.pet, 'axolotl');
  r = equipItem(buyItem(r, 'pet:crab'), 'pet:crab', true);
  assert.equal(r.avatar.look?.pet, 'crab'); // replaces, never two
  // taking off a pet that isn't out changes nothing
  assert.equal(equipItem(r, 'pet:axolotl', false), r);
  r = equipItem(r, 'pet:crab', false);
  assert.equal(r.avatar.look?.pet, 'none');
  assert.ok(r.ownedItemIds.includes('pet:crab'));
});

test('avatar-v2: bottoms/shoes/layers ownership, equip and fallbacks', () => {
  // free starters need no purchase
  let r = equipItem(rich(0), 'bottom:jeans', true);
  assert.equal(r.avatar.look?.bottom, 'jeans');
  assert.throws(() => buyItem(r, 'shoes:sneakers'), /already own/);
  assert.throws(() => equipItem(r, 'outer:cape', true), /Buy it first/);
  r = equipItem(buyItem({ ...r, coins: 500 }, 'outer:cape'), 'outer:cape', true);
  assert.equal(r.avatar.look?.outer, 'cape');
  r = equipItem(r, 'bottom:jeans', false);
  assert.equal(r.avatar.look?.bottom, 'auto');
  r = equipItem(r, 'outer:cape', false);
  assert.equal(r.avatar.look?.outer, 'none');
});

test('avatar-v2: updateProfile checks ownership of pieces and pets, keeps names', () => {
  const base = rich(0);
  for (const look of [
    { pet: 'dragon' },
    { shoes: 'rocket' },
    { bottom: 'mermaid' },
    { outer: 'wings' },
  ])
    assert.throws(() => updateProfile(base, { look }), /isn't yours/);
  let r = updateProfile(base, {
    look: { build: 'muscular', height: 'tall', bottom: 'shorts', shoesColor: '#ABC' },
  });
  assert.equal(r.avatar.look?.build, 'muscular');
  assert.equal(r.avatar.look?.height, 'tall');
  assert.equal(r.avatar.look?.bottom, 'shorts');
  assert.equal(r.avatar.look?.shoesColor, '#aabbcc');
  r = buyItem({ ...r, coins: 999 }, 'pet:cat');
  r = updateProfile(r, {
    look: { pet: 'cat', petNames: { cat: '  Mochi  ', dragon: 'nope' } },
  });
  assert.equal(r.avatar.look?.pet, 'cat');
  assert.deepEqual(r.avatar.look?.petNames, { cat: 'Mochi', dragon: 'nope' });
  // unknown build ids are coerced, not rejected
  r = updateProfile(r, { look: { build: 'giant' as never } });
  assert.equal(r.avatar.look?.build, 'regular');
});

test('avatar-v2: legacy saved looks load with defaults; unowned pet dropped', () => {
  const r = normalize('u', {
    ownedItemIds: [],
    avatar: {
      base: 'valko',
      equippedMedalIds: [],
      look: { ...VALKO_LOOK, build: undefined, pet: 'dragon' },
    },
  });
  assert.equal(r.avatar.look?.build, 'regular');
  assert.equal(r.avatar.look?.pet, 'none');
});

test('name is capped at 24 characters', () => {
  assert.equal(cleanName('x'.repeat(40)).length, 24);
});

test('pushRecent dedupes and caps', () => {
  let list: string[] = [];
  for (let i = 0; i < 20; i++)
    list = pushRecent(list, `#0000${(i % 15).toString(16)}0`);
  assert.equal(list.length, 12);
  assert.equal(pushRecent(['#aaaaaa', '#bbbbbb'], '#BBB')[0], '#bbbbbb');
});

test('normalize keeps economy fields, look and room; strips bookkeeping in toPublic', () => {
  const r = normalize('u', {
    coins: 12.7,
    xp: -3,
    ownedItemIds: ['item:crown'],
    avatar: {
      base: 'valko',
      equippedMedalIds: [],
      look: { ...VALKO_LOOK, items: ['crown'] },
    },
  });
  assert.equal(r.coins, 12);
  assert.equal(r.xp, 0);
  assert.deepEqual(r.avatar.look?.items, ['crown']);
  const pub = toPublic(r) as unknown as Record<string, unknown>;
  assert.ok(!('answerLog' in pub) && !('rewardedSkills' in pub));
  // equipping medals must not wipe the look
  const withMedal = { ...r, medals: [{ id: 'm', title: 'M', icon: '🏅' }] };
  assert.ok(equipMedals(withMedal, ['m']).avatar.look);
});

test('legacy records without economy fields load', () => {
  const r = normalize('u', { completedSkills: ['a'] } as never);
  assert.equal(r.coins, 0);
  assert.deepEqual(r.ownedItemIds, []);
  assert.equal(r.avatar.look, undefined);
});

console.log(`economy: ${passed} tests passed`);
