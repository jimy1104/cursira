'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { QuestionGame } from '@/components/learn/games/question-game';
import type { Lesson, Question } from '@/lib/learn/types';
import { Feedback } from './feedback';
import { HowWePicked, ReadDeeper } from './funnel-panel';
import { cx, GhostButton, GlassCard, PrimaryButton } from './glass';
import { findKeyPoint, formatTime } from './utils';
import { loadYouTubeApi, type YTPlayer, YT_STATE } from './youtube';

export function VideoStep({
  lesson,
  results,
  distractors,
  onAnswer,
  onContinue,
}: {
  lesson: Lesson;
  results: Record<string, boolean>;
  distractors: string[];
  onAnswer: (q: Question, correct: boolean) => void;
  onContinue: () => void;
}) {
  const { video } = lesson;
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>(
    'loading',
  );
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(video.durationSec || 0);
  const [ended, setEnded] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);

  // Checkpoints in time order; ones without atSec are asked at the end.
  const checkpoints = useMemo(
    () =>
      [...lesson.checkpoints].sort(
        (a, b) =>
          ('atSec' in a && a.atSec != null ? a.atSec : Number.MAX_VALUE) -
          ('atSec' in b && b.atSec != null ? b.atSec : Number.MAX_VALUE),
      ),
    [lesson.checkpoints],
  );
  const atSecOf = (q: Question) =>
    'atSec' in q && typeof q.atSec === 'number' ? q.atSec : null;

  const resultsRef = useRef(results);
  resultsRef.current = results;
  const activeRef = useRef(activeId);
  activeRef.current = activeId;

  const nextUnanswered = (t: number, includeAll: boolean) =>
    checkpoints.find((q) => {
      if (q.id in resultsRef.current) return false;
      const at = atSecOf(q);
      return includeAll || (at !== null && t >= at);
    });

  // Create the YouTube player.
  useEffect(() => {
    let cancelled = false;
    let player: YTPlayer | null = null;
    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !hostRef.current) return;
        const mount = document.createElement('div');
        hostRef.current.replaceChildren(mount);
        player = new YT.Player(mount, {
          videoId: video.youtubeId,
          width: '100%',
          height: '100%',
          playerVars: {
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            cc_load_policy: 1,
            hl: 'en',
          },
          events: {
            onReady: (e) => {
              if (cancelled) return;
              playerRef.current = e.target;
              const d = e.target.getDuration();
              if (d > 0) setDuration(d);
              setStatus('ready');
            },
            onStateChange: (e) => {
              if (e.data === YT_STATE.ENDED) {
                setEnded(true);
                const pending = nextUnanswered(Number.MAX_VALUE, true);
                if (pending) setActiveId(pending.id);
              }
              if (e.data === YT_STATE.PLAYING) {
                const d = e.target.getDuration();
                if (d > 0) setDuration(d);
                // Do not let the video run while a question is open.
                if (activeRef.current) e.target.pauseVideo();
              }
            },
            onError: () => !cancelled && setStatus('failed'),
          },
        });
      })
      .catch(() => !cancelled && setStatus('failed'));
    return () => {
      cancelled = true;
      try {
        player?.destroy();
      } catch {
        // player may already be gone
      }
      playerRef.current = null;
    };
  }, [video.youtubeId]);

  // Watch the playhead and pause at checkpoints.
  useEffect(() => {
    if (status !== 'ready') return;
    const id = window.setInterval(() => {
      const p = playerRef.current;
      if (!p) return;
      const t = p.getCurrentTime();
      setTime(t);
      if (activeRef.current) return;
      if (p.getPlayerState() !== YT_STATE.PLAYING) return;
      const due = nextUnanswered(t, false);
      if (due) {
        p.pauseVideo();
        setActiveId(due.id);
      }
    }, 300);
    return () => window.clearInterval(id);
  }, [status, checkpoints]);

  // Fallback: if the player can't load, ask the checkpoints in a row.
  useEffect(() => {
    if (status === 'failed' && !activeRef.current) {
      const pending = nextUnanswered(0, true);
      if (pending) setActiveId(pending.id);
    }
  }, [status]);

  const active = checkpoints.find((q) => q.id === activeId) ?? null;
  const activeAnswered = active ? active.id in results : false;
  const answeredCount = checkpoints.filter((q) => q.id in results).length;
  const allAnswered = answeredCount === checkpoints.length;

  const resume = () => {
    setActiveId(null);
    const pending =
      ended || status === 'failed' ? nextUnanswered(0, true) : undefined;
    if (pending) {
      setActiveId(pending.id);
      return;
    }
    if (status === 'ready' && !ended) playerRef.current?.playVideo();
  };

  const total = duration || video.durationSec || 1;

  return (
    <div className="flex flex-col gap-4">
      <GlassCard className="p-2 sm:p-3">
        {/* Video and overlay share one grid cell so the overlay can grow on phones. */}
        <div className="grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-2xl bg-black/60 [&>*]:[grid-area:1/1]">
          <div className="relative aspect-video w-full">
            <div
              ref={hostRef}
              className="absolute inset-0 [&_iframe]:size-full"
            />
            {status !== 'ready' && (
              <VideoPoster
                thumbnailUrl={video.thumbnailUrl}
                youtubeId={video.youtubeId}
                failed={status === 'failed'}
              />
            )}
          </div>

          <AnimatePresence>
            {active && (
              <motion.div
                key={active.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="z-10 flex min-h-full items-center justify-center bg-slate-950/75 p-3 backdrop-blur-md sm:p-6"
              >
                <motion.div
                  initial={{ y: 24, scale: 0.96 }}
                  animate={{ y: 0, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 240, damping: 22 }}
                  className="w-full max-w-xl text-white"
                >
                  <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-cyan-200">
                    <span className="size-2 animate-pulse rounded-full bg-cyan-300" />
                    Quick check
                    {atSecOf(active) !== null &&
                      ` · ${formatTime(atSecOf(active) ?? 0)}`}
                  </p>
                  <QuestionGame
                    question={active}
                    compact
                    distractors={distractors}
                    onAnswer={(ok) => onAnswer(active, ok)}
                  />
                  {activeAnswered && (
                    <div className="mt-4 flex flex-col gap-3">
                      <Feedback
                        question={active}
                        correct={results[active.id]}
                        keyPoint={
                          results[active.id]
                            ? undefined
                            : findKeyPoint(lesson, active)
                        }
                      />
                      <PrimaryButton onClick={resume} className="self-end">
                        {status === 'ready' && !ended
                          ? '▶ Keep watching'
                          : 'Next'}
                      </PrimaryButton>
                    </div>
                  )}
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Progress bar with checkpoint markers */}
        <div className="relative mx-1 mt-3 h-2 rounded-full bg-white/15">
          <div
            className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-sky-400 transition-[width] duration-300"
            style={{ width: `${Math.min(100, (time / total) * 100)}%` }}
          />
          {checkpoints.map((q) => {
            const at = atSecOf(q);
            if (at === null) return null;
            const done = q.id in results;
            return (
              <span
                key={q.id}
                title={`Checkpoint at ${formatTime(at)}`}
                className={cx(
                  'absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white',
                  done
                    ? results[q.id]
                      ? 'bg-emerald-400'
                      : 'bg-amber-300'
                    : 'bg-slate-800',
                )}
                style={{ left: `${Math.min(100, (at / total) * 100)}%` }}
              />
            );
          })}
        </div>
      </GlassCard>

      <GlassCard className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold sm:text-lg">
            {video.title}
          </h2>
          <p className="text-sm text-white/65">
            {video.channel}
            {video.durationSec > 0 && ` · ${formatTime(video.durationSec)}`}
            {checkpoints.length > 0 &&
              ` · ${answeredCount}/${checkpoints.length} checkpoints`}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          {status === 'failed' && !allAnswered && !active && (
            <GhostButton
              onClick={() => {
                const pending = nextUnanswered(0, true);
                if (pending) setActiveId(pending.id);
              }}
            >
              Answer checkpoints
            </GhostButton>
          )}
          <PrimaryButton onClick={onContinue} disabled={!allAnswered}>
            Start practice →
          </PrimaryButton>
        </div>
      </GlassCard>
      {!allAnswered && (
        <p className="px-2 text-center text-sm text-white/70 drop-shadow">
          The video pauses for quick checks along the way — answer them to
          unlock practice.
        </p>
      )}
      <HowWePicked lesson={lesson} />
      <ReadDeeper sources={lesson.sources} />
    </div>
  );
}

function VideoPoster({
  thumbnailUrl,
  youtubeId,
  failed,
}: {
  thumbnailUrl: string;
  youtubeId: string;
  failed: boolean;
}) {
  return (
    <div className="absolute inset-0 flex items-center justify-center">
      {thumbnailUrl && (
        <img
          src={thumbnailUrl}
          alt=""
          className="absolute inset-0 size-full object-cover opacity-50"
        />
      )}
      <div className="relative flex flex-col items-center gap-2 px-4 text-center text-white">
        {failed ? (
          <>
            <p className="text-sm font-medium">
              The video player could not load here.
            </p>
            <a
              href={`https://www.youtube.com/watch?v=${youtubeId}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-full bg-white/20 px-4 py-2 text-sm font-semibold backdrop-blur hover:bg-white/30"
            >
              Watch on YouTube ↗
            </a>
          </>
        ) : (
          <motion.span
            className="size-10 rounded-full border-4 border-white/30 border-t-cyan-300"
            animate={{ rotate: 360 }}
            transition={{
              duration: 1,
              repeat: Number.POSITIVE_INFINITY,
              ease: 'linear',
            }}
          />
        )}
      </div>
    </div>
  );
}
