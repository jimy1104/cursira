'use client';

import { AnimatePresence, motion } from 'framer-motion';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CharacterStage,
  type StagePet,
} from '@/components/learn/avatar/character-stage';
import {
  type CreatorTab,
  CreatorPanel,
} from '@/components/learn/avatar/creator';
import { Onboarding } from '@/components/learn/avatar/onboarding';
import { PixelCoin } from '@/components/learn/avatar/pixel-coin';
import { RoomPanel } from '@/components/learn/avatar/room-panel';
import { ShopPanel } from '@/components/learn/avatar/shop-panel';
import {
  patchLearner,
  postLearner,
  refreshLearner,
  useLearner,
} from '@/components/learn/avatar/use-learner';
import {
  DEFAULT_ROOM,
  NONE,
  petName,
  randomLook,
  VALKO_LOOK,
} from '@/lib/learn/avatar/catalog';
import { emitOcean } from '@/lib/learn/ocean-events';
import { MAX_EQUIPPED } from '@/lib/learn/progress/catalog';
import { levelFromXp, pushRecent } from '@/lib/learn/progress/economy';
import type { AvatarLook, CouponId, Medal, RoomStyle } from '@/lib/learn/types';
import { CouponWallet } from './coupon-wallet';
import { MedalShelf } from './medal-shelf';
import { btnCoral, glass, glassSoft } from './styles';

function Stat({
  label,
  value,
  icon,
}: { label: string; value: number | string; icon: string }) {
  return (
    <div className={`${glassSoft} flex flex-col items-center px-2 py-2`}>
      <span className="text-lg" aria-hidden>
        {icon}
      </span>
      <span className="text-lg font-black leading-none">{value}</span>
      <span className="mt-1 text-center text-[9px] font-semibold uppercase tracking-wider text-white/70">
        {label}
      </span>
    </div>
  );
}

function useStageSize() {
  const [size, setSize] = useState(150);
  useEffect(() => {
    const fit = () =>
      setSize(
        window.innerWidth >= 1024 ? 184 : window.innerWidth >= 640 ? 170 : 146,
      );
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  return size;
}

type StudioTab = 'look' | 'room' | 'shop';

export function ProfileView() {
  const { data, error } = useLearner();
  const [selected, setSelected] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [studio, setStudio] = useState<StudioTab>('look');
  const [creatorTab, setCreatorTab] = useState<CreatorTab>('face');
  const [draft, setDraft] = useState<AvatarLook | null>(null);
  const [preview, setPreview] = useState<AvatarLook | null>(null);
  const [jump, setJump] = useState(0);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const stageSize = useStageSize();
  const saveTimer = useRef<ReturnType<typeof setTimeout>>();
  const stageRef = useRef<HTMLElement>(null);
  const [stageVisible, setStageVisible] = useState(true);
  const hasLook = Boolean(data?.progress.avatar.look);

  // Phones: when the big stage scrolls away, a mini live preview floats in.
  useEffect(() => {
    const el = stageRef.current;
    if (!el || !hasLook) return;
    const io = new IntersectionObserver(([e]) => setStageVisible(e.intersectionRatio > 0.25), {
      threshold: [0, 0.25, 0.5],
    });
    io.observe(el);
    return () => io.disconnect();
  }, [hasLook]);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((t) => (t === msg ? null : t)), 2600);
  }, []);

  const progress = data?.progress;
  const savedLook = progress?.avatar.look;
  const look = preview ?? draft ?? savedLook ?? VALKO_LOOK;
  const room: RoomStyle = progress?.room ?? DEFAULT_ROOM;
  const recent = progress?.recentColors ?? [];
  const owned = progress?.ownedItemIds ?? [];
  const coins = progress?.coins ?? 0;
  const lvl = data?.level ?? levelFromXp(progress?.xp ?? 0);
  const dirty =
    draft !== null &&
    JSON.stringify(draft) !== JSON.stringify(savedLook ?? VALKO_LOOK);

  const medalsById = useMemo(
    () => new Map((progress?.medals ?? []).map((m) => [m.id, m])),
    [progress?.medals],
  );
  const equippedIds = progress?.avatar.equippedMedalIds ?? [];
  const equipped = equippedIds
    .map((id) => medalsById.get(id))
    .filter((m): m is Medal => Boolean(m));

  /* ---------------- persistence helpers */

  const saveProfile = useCallback(
    async (body: Record<string, unknown>) => {
      const res = await postLearner('/api/progress/profile', body);
      if (!res.ok) flash(res.error);
      return res.ok;
    },
    [flash],
  );

  function queueRoomSave(
    nextRoom: RoomStyle,
    nextRecent: string[],
    delay: number,
  ) {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void saveProfile({ room: nextRoom, recentColors: nextRecent });
    }, delay);
  }

  function onRoom(nextRoom: RoomStyle, commit: boolean) {
    patchLearner((d) => ({
      ...d,
      progress: { ...d.progress, room: nextRoom },
    }));
    queueRoomSave(nextRoom, recent, commit ? 250 : 900);
  }

  function onRecent(hex: string) {
    const next = pushRecent(recent, hex);
    patchLearner((d) => ({
      ...d,
      progress: { ...d.progress, recentColors: next },
    }));
    queueRoomSave(room, next, 400);
  }

  async function buy(itemId: string, equipNow = true): Promise<boolean> {
    const res = await postLearner('/api/progress/buy', {
      itemId,
      equip: equipNow,
    });
    if (!res.ok) {
      flash(res.error);
      emitOcean('wrong');
      return false;
    }
    emitOcean('correct');
    setJump((j) => j + 1);
    flash('New in your closet! ✨');
    return true;
  }

  async function equipItem(itemId: string, on: boolean) {
    setPreview(null);
    const res = await postLearner('/api/progress/equip', {
      itemId,
      equipped: on,
    });
    if (!res.ok) flash(res.error);
    else if (on) setJump((j) => j + 1);
    setDraft(null);
  }

  async function saveLook() {
    if (!draft) return;
    const ok = await saveProfile({ look: draft });
    if (ok) {
      setDraft(null);
      setJump((j) => j + 1);
      emitOcean('complete');
      flash('Looking great! Saved.');
    }
  }

  async function renamePet(name: string) {
    const key = savedLook?.pet;
    if (!key || key === NONE) return;
    const petNames = { ...savedLook?.petNames, [key]: name };
    if (draft) setDraft({ ...draft, petNames: { ...draft.petNames, [key]: name } });
    const ok = await saveProfile({ look: { petNames } });
    if (ok) {
      setJump((j) => j + 1);
      flash(`Say hi to ${name.trim()}! 💖`);
    }
  }

  async function saveName(name: string) {
    setNameDraft(null);
    if (name.trim() === (progress?.displayName ?? '')) return;
    await saveProfile({ displayName: name });
  }

  /* ---------------- medals (unchanged behaviour, new character) */

  async function saveEquipped(next: string[]) {
    patchLearner((d) => ({
      ...d,
      progress: {
        ...d.progress,
        avatar: { ...d.progress.avatar, equippedMedalIds: next },
      },
    }));
    const res = await postLearner('/api/progress/equip', {
      equippedMedalIds: next,
    });
    if (!res.ok) {
      flash(res.error);
      void refreshLearner();
    }
  }

  function placeAt(medalId: string, slotIndex: number) {
    const rest = equippedIds.filter((id) => id !== medalId);
    if (rest.length >= MAX_EQUIPPED)
      rest.splice(Math.min(slotIndex, rest.length - 1), 1);
    rest.splice(Math.min(slotIndex, rest.length), 0, medalId);
    setSelected(null);
    emitOcean('correct');
    setJump((j) => j + 1);
    void saveEquipped(rest);
  }

  function unequip(medalId: string) {
    setSelected(null);
    void saveEquipped(equippedIds.filter((id) => id !== medalId));
  }

  function onShelfTap(medalId: string) {
    if (equippedIds.includes(medalId)) return unequip(medalId);
    if (equippedIds.length < MAX_EQUIPPED)
      return placeAt(medalId, equippedIds.length);
    setSelected((s) => (s === medalId ? null : medalId));
    flash('All slots are full — tap a medal on your buddy to swap it.');
  }

  function onSlotTap(slotIndex: number) {
    if (selected) placeAt(selected, slotIndex);
    else if (!equippedIds[slotIndex])
      flash('Pick a medal from the shelf first.');
  }

  async function redeem(id: CouponId): Promise<boolean> {
    const res = await postLearner('/api/progress/redeem', { couponId: id });
    if (!res.ok) {
      flash(res.error);
      emitOcean('wrong');
      return false;
    }
    emitOcean('complete');
    return true;
  }

  /* ---------------- render */

  if (error && !data)
    return (
      <div className={`${glass} mx-auto max-w-md p-6 text-center`}>{error}</div>
    );
  if (!data || !progress) {
    return (
      <div
        className={`${glass} mx-auto flex max-w-md items-center justify-center gap-3 p-8`}
      >
        <motion.span
          className="text-3xl"
          animate={{ y: [0, -8, 0] }}
          transition={{ repeat: Number.POSITIVE_INFINITY, duration: 1.2 }}
        >
          🫧
        </motion.span>
        Surfacing your treasures…
      </div>
    );
  }

  const displayName = progress.displayName || 'Little diver';
  const stagePet: StagePet | null =
    look.pet && look.pet !== NONE
      ? {
          key: look.pet,
          name: petName(look),
          onRename: savedLook?.pet === look.pet ? renamePet : undefined,
        }
      : null;
  const studioTabs: { id: StudioTab; label: string; icon: string }[] = [
    { id: 'look', label: 'Look', icon: '🪞' },
    { id: 'room', label: 'Room', icon: '🎨' },
    { id: 'shop', label: 'Shop', icon: '🛍️' },
  ];

  return (
    <>
      <AnimatePresence>
        {!savedLook && (
          <Onboarding
            key="onboarding"
            ownedIds={owned}
            recent={recent}
            onRecent={onRecent}
            onFinish={async (l, name) => {
              await saveProfile({ look: l, displayName: name, room });
              emitOcean('complete');
              setJump((j) => j + 1);
            }}
          />
        )}
      </AnimatePresence>

      {savedLook && (
        <>
          <div className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-5">
            <div className="flex flex-col gap-3 lg:sticky lg:top-4 lg:self-start">
              <section
                ref={stageRef}
                className="overflow-hidden rounded-[28px] shadow-[0_20px_50px_rgba(0,15,35,0.45)] ring-1 ring-white/15"
                aria-label="Your character"
              >
                <CharacterStage
                  look={look}
                  room={room}
                  size={stageSize}
                  jumpKey={jump}
                  pet={stagePet}
                  onCharacterTap={() => setJump((j) => j + 1)}
                  medals={{
                    equipped,
                    armed: Boolean(selected),
                    showEmpty: Boolean(selected),
                    onDropMedal: placeAt,
                    onSlotTap,
                    onUnequip: unequip,
                  }}
                  className="h-[clamp(300px,46vh,470px)]"
                >
                  <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-col gap-1.5">
                      {nameDraft === null ? (
                        <button
                          type="button"
                          onClick={() =>
                            setNameDraft(progress.displayName ?? '')
                          }
                          className="group flex min-w-0 items-center gap-2 rounded-full bg-white/90 py-1.5 pl-3.5 pr-2.5 text-left text-[#1b2235] shadow-lg backdrop-blur"
                          title="Edit your name"
                        >
                          <span className="truncate text-[15px] font-black">
                            {displayName}
                          </span>
                          <span
                            className="text-xs opacity-50 transition group-hover:opacity-100"
                            aria-hidden
                          >
                            ✏️
                          </span>
                        </button>
                      ) : (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void saveName(nameDraft);
                          }}
                        >
                          <input
                            autoFocus
                            value={nameDraft}
                            maxLength={24}
                            onChange={(e) => setNameDraft(e.target.value)}
                            onBlur={() => void saveName(nameDraft)}
                            onKeyDown={(e) =>
                              e.key === 'Escape' && setNameDraft(null)
                            }
                            placeholder="Your name"
                            aria-label="Display name"
                            className="w-48 rounded-full bg-white px-3.5 py-1.5 text-[15px] font-black text-[#1b2235] shadow-lg outline-none ring-2 ring-[#4f8cff]"
                          />
                        </form>
                      )}
                      <div className="flex items-center gap-2 self-start rounded-full bg-[#151826]/80 py-1 pl-1 pr-3 text-white shadow backdrop-blur">
                        <span className="rounded-full bg-gradient-to-br from-[#ffd25a] to-[#ff9f43] px-2 py-0.5 text-[11px] font-black text-amber-950">
                          Lv {lvl.level}
                        </span>
                        <div
                          className="h-1.5 w-16 overflow-hidden rounded-full bg-white/20"
                          title={`${lvl.xpInto}/${lvl.xpNeeded} XP`}
                        >
                          <motion.div
                            className="h-full rounded-full bg-[#7ef0c2]"
                            animate={{
                              width: `${(lvl.xpInto / lvl.xpNeeded) * 100}%`,
                            }}
                          />
                        </div>
                        <span className="text-[10px] font-bold text-white/60">
                          {lvl.xpInto}/{lvl.xpNeeded}
                        </span>
                      </div>
                    </div>
                    <div className="hidden shrink-0 items-center gap-1.5 rounded-full bg-[#151826]/80 px-3 py-1.5 text-sm font-black text-amber-200 shadow backdrop-blur lg:flex">
                      <PixelCoin size={16} />
                      {coins}
                    </div>
                  </div>
                  {data.anonymous && (
                    <span className="absolute bottom-3 left-3 rounded-full bg-black/35 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/80 backdrop-blur">
                      Guest
                    </span>
                  )}
                </CharacterStage>
              </section>

              <div className="grid grid-cols-4 gap-2">
                <Stat
                  icon="📚"
                  label="Skills"
                  value={progress.completedSkills.length}
                />
                <Stat
                  icon="🔥"
                  label="Day streak"
                  value={progress.streakDays}
                />
                <Stat icon="🏅" label="Medals" value={progress.medals.length} />
                <Stat
                  icon="⚔️"
                  label="Duel streak"
                  value={data.duel?.winStreak ?? 0}
                />
              </div>
            </div>

            <section
              className="flex flex-col gap-4 rounded-[28px] bg-[#151826]/95 p-3.5 text-white shadow-[0_20px_50px_rgba(0,10,30,0.5)] ring-1 ring-white/10 sm:p-5"
              aria-label="Customize"
            >
              <div
                className="mx-auto -mt-1 h-1.5 w-12 rounded-full bg-white/15 lg:hidden"
                aria-hidden
              />
              <div className="flex items-center gap-2">
                <div
                  className="flex flex-1 gap-1 rounded-full bg-black/40 p-1"
                  role="tablist"
                  aria-label="Studio"
                >
                  {studioTabs.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={studio === t.id}
                      onClick={() => {
                        setStudio(t.id);
                        setPreview(null);
                      }}
                      className={`relative flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-sm font-extrabold transition ${
                        studio === t.id
                          ? 'text-[#1b1f2e]'
                          : 'text-white/65 hover:text-white'
                      }`}
                    >
                      {studio === t.id && (
                        <motion.span
                          layoutId="studio-pill"
                          className="absolute inset-0 rounded-full bg-gradient-to-b from-white to-[#e9e2d6] shadow"
                          transition={{
                            type: 'spring',
                            stiffness: 500,
                            damping: 34,
                          }}
                        />
                      )}
                      <span className="relative" aria-hidden>
                        {t.icon}
                      </span>
                      <span className="relative">{t.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {studio === 'look' && (
                <>
                  <CreatorPanel
                    look={draft ?? savedLook ?? VALKO_LOOK}
                    onLook={(l) => setDraft(l)}
                    ownedIds={owned}
                    coins={coins}
                    recent={recent}
                    onRecent={onRecent}
                    onBuy={(id) => buy(id, false)}
                    tab={creatorTab}
                    onTab={setCreatorTab}
                  />
                  <div className="sticky bottom-[84px] z-10 -mx-1 flex flex-wrap items-center gap-2 rounded-2xl bg-[#151826]/95 p-1 backdrop-blur">
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(randomLook(owned));
                        setJump((j) => j + 1);
                      }}
                      className="rounded-full bg-white/10 px-3.5 py-2.5 text-sm font-extrabold hover:bg-white/15"
                      title="Randomize"
                    >
                      🎲 Random
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(VALKO_LOOK);
                        setJump((j) => j + 1);
                      }}
                      className="rounded-full bg-white/10 px-3.5 py-2.5 text-sm font-extrabold hover:bg-white/15"
                      title="Valko preset"
                    >
                      🐱 Valko
                    </button>
                    {dirty && (
                      <button
                        type="button"
                        onClick={() => setDraft(null)}
                        className="rounded-full px-3 py-2.5 text-sm font-bold text-white/60 hover:text-white"
                      >
                        Undo
                      </button>
                    )}
                    <motion.button
                      type="button"
                      disabled={!dirty}
                      onClick={saveLook}
                      animate={dirty ? { scale: [1, 1.04, 1] } : { scale: 1 }}
                      transition={
                        dirty
                          ? { duration: 1.4, repeat: Number.POSITIVE_INFINITY }
                          : {}
                      }
                      className="ml-auto rounded-full bg-[#4f8cff] px-6 py-2.5 text-sm font-extrabold text-white shadow-[0_4px_0_#2f62c9] transition active:translate-y-[2px] active:shadow-none disabled:bg-white/10 disabled:text-white/40 disabled:shadow-none"
                    >
                      {dirty ? 'Save look' : 'Saved ✓'}
                    </motion.button>
                  </div>
                </>
              )}

              {studio === 'room' && (
                <RoomPanel
                  room={room}
                  onRoom={onRoom}
                  recent={recent}
                  onRecent={onRecent}
                />
              )}

              {studio === 'shop' && (
                <ShopPanel
                  look={savedLook ?? VALKO_LOOK}
                  ownedIds={owned}
                  coins={coins}
                  onBuy={(id) => buy(id, true)}
                  onEquip={equipItem}
                  onPreview={(l) => {
                    setPreview(l);
                    setJump((j) => j + 1);
                  }}
                />
              )}

              {studio === 'shop' && preview && (
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="self-center text-xs font-bold text-white/55 underline-offset-4 hover:underline"
                >
                  Stop previewing
                </button>
              )}
            </section>
          </div>

          <div className="mx-auto mt-5 grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
            <MedalShelf
              medals={progress.medals}
              equippedIds={equippedIds}
              selectedId={selected}
              onSelect={onShelfTap}
              onDropBack={unequip}
            />
            <div className="flex flex-col gap-5">
              <CouponWallet
                coupons={data.coupons}
                progress={progress}
                available={data.credits.available}
                onRedeem={redeem}
              />
              <Link
                href="/duel"
                className={`${btnCoral} flex w-full gap-2 text-sm uppercase tracking-wider`}
              >
                ⚔️ Challenge a friend
              </Link>
            </div>
          </div>
        </>
      )}

      <AnimatePresence>
        {savedLook && !stageVisible && (
          <motion.button
            type="button"
            key="mini-stage"
            onClick={() => stageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            initial={{ scale: 0.4, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.4, opacity: 0, y: 20 }}
            transition={{ type: 'spring', stiffness: 420, damping: 26 }}
            className="fixed bottom-[92px] right-3 z-40 overflow-hidden rounded-[22px] shadow-[0_12px_30px_rgba(0,0,0,0.45)] ring-[3px] ring-white lg:hidden"
            aria-label="Live preview – back to your character"
          >
            <CharacterStage
              look={look}
              room={room}
              size={stagePet ? 52 : 66}
              jumpKey={jump}
              pet={stagePet ? { key: stagePet.key, name: stagePet.name } : null}
              className="h-[112px] w-[96px]"
            />
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            role="status"
            className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900/90 px-4 py-2 text-sm font-semibold text-white shadow-xl backdrop-blur"
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 30, opacity: 0 }}
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
