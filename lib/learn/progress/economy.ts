// Coins, XP/levels, the item shop and profile edits. Pure functions on
// ProgressRecord – no I/O, unit tested in __tests__/economy.test.ts.
import {
  AUTO,
  getPiece,
  getShopItem,
  KIND_FIELD,
  NONE,
  ownsItem,
  sanitizeLook,
  sanitizeRoom,
  toggleAccessory,
  VALKO_LOOK,
  withItem,
  withoutItem,
} from '../avatar/catalog';
import { normalizeHex } from '../color';
import type { AvatarLook, RewardGrant, RoomStyle } from '../types';
import { dayKey, type ProgressRecord, RewardError, touchStreak } from './logic';

export const COINS_PER_ANSWER = 5;
export const XP_PER_ANSWER = 10;
export const COINS_PER_SKILL = 50;
export const XP_PER_SKILL = 100;
/** Rewarded correct answers per skill per (UTC) day – stops replay farming. */
export const ANSWER_CAP_PER_SKILL_PER_DAY = 30;
export const MAX_NAME_LENGTH = 24;
export const MAX_RECENT_COLORS = 12;

/** +10 coins per streak day beyond the first, capped at a week (max +60). */
export function streakBonus(streakDays: number): number {
  return Math.max(0, Math.min(streakDays, 7) - 1) * 10;
}

/** XP needed to go from `level` to `level + 1`: 100, 150, 200, … */
export function xpForNextLevel(level: number): number {
  return 100 + 50 * (level - 1);
}

export function levelFromXp(xp: number): {
  level: number;
  xpInto: number;
  xpNeeded: number;
} {
  let level = 1;
  let rest = Math.max(0, Math.floor(xp));
  while (rest >= xpForNextLevel(level)) {
    rest -= xpForNextLevel(level);
    level += 1;
  }
  return { level, xpInto: rest, xpNeeded: xpForNextLevel(level) };
}

function grant(
  record: ProgressRecord,
  coins: number,
  xp: number,
  streak = 0,
): { record: ProgressRecord; grant: RewardGrant } {
  const levelBefore = levelFromXp(record.xp).level;
  const next = {
    ...record,
    coins: record.coins + coins + streak,
    xp: record.xp + xp,
  };
  return {
    record: next,
    grant: {
      coins: coins + streak,
      xp,
      streakBonus: streak,
      levelBefore,
      levelAfter: levelFromXp(next.xp).level,
    },
  };
}

const NOTHING = (record: ProgressRecord) => grant(record, 0, 0);

/** +5 coins / +10 XP for a correct answer (capped per skill per day). */
export function rewardAnswer(
  record: ProgressRecord,
  skillSlug: string,
  now = new Date(),
): { record: ProgressRecord; grant: RewardGrant } {
  const day = dayKey(now);
  const counts = record.answerLog.day === day ? record.answerLog.counts : {};
  const used = counts[skillSlug] ?? 0;
  if (used >= ANSWER_CAP_PER_SKILL_PER_DAY) return NOTHING(record);
  const logged: ProgressRecord = {
    ...record,
    answerLog: { day, counts: { ...counts, [skillSlug]: used + 1 } },
  };
  return grant(logged, COINS_PER_ANSWER, XP_PER_ANSWER);
}

/**
 * +50 coins / +100 XP the first time a skill is completed, plus the streak
 * bonus. Idempotent per skill, so the lesson's POST /api/progress and the
 * reward endpoint can both call it.
 */
export function rewardComplete(
  record: ProgressRecord,
  skillSlug: string,
  now = new Date(),
): { record: ProgressRecord; grant: RewardGrant } {
  if (record.rewardedSkills.includes(skillSlug)) return NOTHING(record);
  const touched = touchStreak(record, now);
  const marked: ProgressRecord = {
    ...touched,
    rewardedSkills: [...touched.rewardedSkills, skillSlug],
  };
  return grant(
    marked,
    COINS_PER_SKILL,
    XP_PER_SKILL,
    streakBonus(marked.streakDays),
  );
}

export const COINS_PER_TEACH = 40;
export const XP_PER_TEACH = 80;

/** "Taught Valko" (Feynman mastery): once per skill, idempotent via tutor state. */
export function rewardTaught(
  record: ProgressRecord,
  skillSlug: string,
): { record: ProgressRecord; grant: RewardGrant } {
  const state = record.tutor[skillSlug];
  if (!state?.mastered || state.rewarded) return NOTHING(record);
  const marked: ProgressRecord = {
    ...record,
    tutor: { ...record.tutor, [skillSlug]: { ...state, rewarded: true } },
  };
  return grant(marked, COINS_PER_TEACH, XP_PER_TEACH);
}

export function buyItem(
  record: ProgressRecord,
  itemId: string,
): ProgressRecord {
  const shopItem = getShopItem(itemId);
  if (!shopItem) throw new RewardError('That item is not in the shop.', 404);
  if (ownsItem(record.ownedItemIds, itemId)) {
    throw new RewardError('You already own this.', 409);
  }
  if (record.coins < shopItem.price) {
    throw new RewardError(
      `You need ${shopItem.price - record.coins} more coins for ${shopItem.label}.`,
      409,
    );
  }
  return {
    ...record,
    coins: record.coins - shopItem.price,
    ownedItemIds: [...record.ownedItemIds, itemId],
  };
}

export function currentLook(record: ProgressRecord): AvatarLook {
  return sanitizeLook(record.avatar.look ?? VALKO_LOOK);
}

function withLook(record: ProgressRecord, look: AvatarLook): ProgressRecord {
  return { ...record, avatar: { ...record.avatar, look } };
}

/** Put on (or take off) an owned outfit/accessory. */
export function equipItem(
  record: ProgressRecord,
  itemId: string,
  equipped: boolean,
): ProgressRecord {
  const shopItem = getShopItem(itemId);
  if (!shopItem) throw new RewardError('Unknown item.', 404);
  if (!ownsItem(record.ownedItemIds, itemId)) {
    throw new RewardError('Buy it first!', 403);
  }
  const look = currentLook(record);
  if (shopItem.kind === 'outfit') {
    // Outfits can't be "removed" to nothing: removing falls back to the wetsuit.
    return withLook(record, {
      ...look,
      outfit: equipped ? shopItem.key : 'wetsuit',
    });
  }
  if (shopItem.kind === 'item')
    return withLook(record, toggleAccessory(look, shopItem.key, equipped));
  // bottoms/shoes fall back to 'auto', layers and pets to 'none'; taking off
  // something that isn't on is a no-op.
  if (!equipped && look[KIND_FIELD[shopItem.kind].field] !== shopItem.key)
    return record;
  return withLook(
    record,
    equipped ? withItem(look, shopItem) : withoutItem(look, shopItem),
  );
}

export interface ProfilePatch {
  displayName?: string;
  look?: Partial<AvatarLook>;
  room?: Partial<RoomStyle>;
  recentColors?: string[];
}

export function cleanName(name: string): string {
  const visible = Array.from(name)
    .filter((ch) => {
      const code = ch.codePointAt(0) ?? 0;
      return code >= 32 && code !== 127 && ch !== '<' && ch !== '>';
    })
    .join('');
  return Array.from(visible.replace(/\s+/g, ' ').trim())
    .slice(0, MAX_NAME_LENGTH)
    .join('');
}

export function updateProfile(
  record: ProgressRecord,
  patch: ProfilePatch,
): ProgressRecord {
  let next = record;
  if (patch.displayName !== undefined) {
    const name = cleanName(patch.displayName);
    next = { ...next, displayName: name || undefined };
  }
  if (patch.look) {
    const ids = [
      ...(patch.look.items ?? []).map((k) => `item:${k}`),
      patch.look.outfit ? `outfit:${patch.look.outfit}` : '',
    ];
    for (const kind of Object.keys(KIND_FIELD) as (keyof typeof KIND_FIELD)[]) {
      const key = patch.look[KIND_FIELD[kind].field];
      if (typeof key === 'string' && key !== AUTO && key !== NONE) {
        const piece = getPiece(kind, key);
        if (piece) ids.push(piece.id);
      }
    }
    for (const id of ids) {
      if (!id) continue;
      if (getShopItem(id) && !ownsItem(next.ownedItemIds, id)) {
        throw new RewardError(
          `${getShopItem(id)?.label} isn't yours yet — buy it in the shop.`,
          403,
        );
      }
    }
    next = withLook(
      next,
      sanitizeLook({ ...currentLook(next), ...patch.look }, next.ownedItemIds),
    );
  }
  if (patch.room) {
    next = { ...next, room: sanitizeRoom({ ...next.room, ...patch.room }) };
  }
  if (patch.recentColors) {
    const seen = new Set<string>();
    const colors: string[] = [];
    for (const c of patch.recentColors) {
      const hex = normalizeHex(c);
      if (hex && !seen.has(hex)) {
        seen.add(hex);
        colors.push(hex);
      }
    }
    next = { ...next, recentColors: colors.slice(0, MAX_RECENT_COLORS) };
  }
  return next;
}

/** Push a color to the front of a recent-colors list (client + server). */
export function pushRecent(list: readonly string[], color: string): string[] {
  const hex = normalizeHex(color);
  if (!hex) return [...list];
  return [hex, ...list.filter((c) => c !== hex)].slice(0, MAX_RECENT_COLORS);
}
