'use client';

import { motion } from 'framer-motion';
import { useState } from 'react';
import { cx, GhostButton, PrimaryButton } from '@/components/learn/lesson/glass';
import { METHOD_INFO } from '@/lib/learn/tutor/methods-info';
import type { MiniQuestion, RemedyPlan } from '@/lib/learn/tutor/types';
import { tutorApi } from './api';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function Section({ icon, title, children, tone = 'glass' }: { icon: string; title: string; children: React.ReactNode; tone?: 'glass' | 'paper' }) {
  return (
    <section className={cx('rounded-3xl p-3.5', tone === 'paper' ? 'tv-sticker' : 'border border-white/15 bg-white/[0.07]')}>
      <h4 className={cx('mb-2 flex items-center gap-2 text-sm font-extrabold', tone === 'paper' ? 'text-[#5b3a22]' : 'text-white')}>
        <span aria-hidden>{icon}</span>
        {title}
      </h4>
      {children}
    </section>
  );
}

function VideoClip({ youtubeId, start, end, label }: { youtubeId: string; start?: number; end?: number; label: string }) {
  const [open, setOpen] = useState(false);
  const params = new URLSearchParams({ autoplay: '1', rel: '0', modestbranding: '1', playsinline: '1' });
  if (start !== undefined) params.set('start', String(Math.floor(start)));
  if (end !== undefined) params.set('end', String(Math.ceil(end)));
  return open ? (
    <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black">
      <iframe
        title={label}
        src={`https://www.youtube-nocookie.com/embed/${youtubeId}?${params}`}
        allow="autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
        className="size-full"
      />
    </div>
  ) : (
    <button type="button" onClick={() => setOpen(true)} className="group relative block aspect-video w-full overflow-hidden rounded-2xl bg-slate-900">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`https://i.ytimg.com/vi/${youtubeId}/mqdefault.jpg`} alt="" className="size-full object-cover opacity-80 transition group-hover:opacity-100" />
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="rounded-full bg-pink-400 px-4 py-2 text-sm font-black text-white shadow-lg">▶ {start !== undefined ? `${fmt(start)}–${fmt(end ?? start + 45)}` : 'Play'}</span>
      </span>
    </button>
  );
}

function Practice({ q }: { q: MiniQuestion }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [typed, setTyped] = useState('');
  const [checked, setChecked] = useState(false);
  if (q.kind === 'mc') {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold">{q.prompt}</p>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {q.options.map((o, i) => (
            <button
              key={o}
              type="button"
              disabled={picked !== null}
              onClick={() => setPicked(i)}
              className={cx(
                'rounded-2xl border px-3 py-2 text-left text-sm transition',
                picked === null ? 'border-white/20 bg-white/10 hover:bg-white/20' : i === q.answerIndex ? 'border-emerald-300 bg-emerald-400/25' : picked === i ? 'border-rose-300 bg-rose-400/25' : 'border-white/10 bg-white/5 opacity-60',
              )}
            >
              {o}
            </button>
          ))}
        </div>
        {picked !== null && (
          <p className="text-xs text-white/80">{picked === q.answerIndex ? '💖 Yes!' : '🙀 Not quite.'} {q.explanation ?? ''}</p>
        )}
      </div>
    );
  }
  const ok = typed.trim().toLowerCase() === q.answer.toLowerCase();
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold">{q.sentence}</p>
      <div className="flex gap-2">
        <input
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            setChecked(false);
          }}
          className="min-w-0 flex-1 rounded-full border border-white/20 bg-white/90 px-3 py-1.5 text-sm text-slate-900 outline-none"
          placeholder="Fill the blank"
          aria-label="Fill the blank"
        />
        <GhostButton onClick={() => setChecked(true)} disabled={!typed.trim()}>
          Check
        </GhostButton>
      </div>
      {checked && <p className="text-xs text-white/80">{ok ? '💖 Yes!' : `🙀 It’s “${q.answer}”.`}</p>}
    </div>
  );
}

function PlanView({ plan, onAskAgain, slug }: { plan: RemedyPlan; onAskAgain: (plan: RemedyPlan) => void; slug: string }) {
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [done, setDone] = useState<boolean[]>(() => plan.miniTask.map(() => false));
  const primary = plan.methods[0];
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-3xl bg-gradient-to-br from-fuchsia-300/25 to-cyan-300/20 p-3.5">
        <p className="text-[11px] font-black uppercase tracking-widest text-pink-100">Valko’s study plan for this gap</p>
        <p className="mt-1 text-sm font-semibold text-white">{plan.conceptText}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {plan.methods.map((m, i) => (
            <span key={m.method} title={m.why} className={cx('rounded-full px-2.5 py-1 text-[11px] font-bold', i === 0 ? 'bg-pink-300 text-[#4b1f3f]' : 'bg-white/12 text-white/85')}>
              {METHOD_INFO[m.method].emoji} {METHOD_INFO[m.method].label}
            </span>
          ))}
        </div>
        {primary && <p className="mt-2 text-xs text-white/80">{primary.why}</p>}
      </div>

      {plan.rewatch && (
        <Section icon="⏪" title={`Rewatch just this part (${fmt(plan.rewatch.startSec)}–${fmt(plan.rewatch.endSec)})`}>
          <VideoClip youtubeId={plan.rewatch.youtubeId} start={plan.rewatch.startSec} end={plan.rewatch.endSec} label={plan.rewatch.label} />
        </Section>
      )}
      {plan.altVideo && (
        <Section icon="🎬" title="Another explanation of the same idea">
          <p className="mb-2 text-xs text-white/75">
            {plan.altVideo.title} · {plan.altVideo.channel} · {Math.round(plan.altVideo.durationSec / 60)} min
          </p>
          <VideoClip youtubeId={plan.altVideo.youtubeId} label={plan.altVideo.title} />
        </Section>
      )}
      {plan.note && (
        <Section icon="📄" title="Note card from a trusted source" tone="paper">
          <p className="text-sm text-[#4a3526]">
            In this paper you’ll find: <span className="font-semibold">“{plan.note.text}”</span>
          </p>
          <a href={plan.note.url} target="_blank" rel="noreferrer" className="mt-1.5 inline-block text-xs font-bold text-[#b0476f] underline">
            {plan.note.title} ↗
          </a>
        </Section>
      )}
      <Section icon="🗂️" title="Flashcard for your Leitner box">
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-2xl bg-white/90 p-3 text-sm font-semibold text-slate-800">
            <span className="block text-[10px] font-black uppercase tracking-wider text-pink-500">Front</span>
            {plan.flashcard.front}
          </div>
          <div className="rounded-2xl bg-white/90 p-3 text-sm text-slate-800">
            <span className="block text-[10px] font-black uppercase tracking-wider text-cyan-600">Back</span>
            {plan.flashcard.back}
          </div>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <GhostButton
            disabled={saved === 'saving' || saved === 'saved'}
            onClick={() => {
              setSaved('saving');
              tutorApi
                .addCards([{ skillSlug: slug, ...plan.flashcard }])
                .then(() => setSaved('saved'))
                .catch(() => setSaved('error'));
            }}
          >
            {saved === 'saved' ? '✓ Saved to box 1' : saved === 'saving' ? 'Saving…' : '💾 Save this flashcard'}
          </GhostButton>
          {saved === 'error' && <span className="text-xs text-rose-200">Could not save. Try again.</span>}
          {saved === 'saved' && <span className="text-xs text-white/70">Back in 1, 7, 15, 30 days.</span>}
        </div>
      </Section>
      <Section icon="🛠️" title="Do it yourself: 5 tiny steps">
        <ol className="flex flex-col gap-1.5">
          {plan.miniTask.map((t, i) => (
            <li key={t}>
              <label className="flex cursor-pointer items-start gap-2 rounded-2xl bg-white/5 px-2.5 py-2 text-sm">
                <input type="checkbox" className="mt-0.5 size-4 accent-pink-400" checked={done[i]} onChange={() => setDone((d) => d.map((x, j) => (j === i ? !x : x)))} />
                <span className={cx(done[i] && 'line-through opacity-60')}>
                  <strong className="mr-1 text-pink-200">{i + 1}.</strong>
                  {t}
                </span>
              </label>
            </li>
          ))}
        </ol>
      </Section>
      {plan.practice.length > 0 && (
        <Section icon="🎯" title="Mini practice on just this gap">
          <div className="flex flex-col gap-4">
            {plan.practice.map((q) => (
              <Practice key={q.kind === 'mc' ? q.prompt : q.sentence} q={q} />
            ))}
          </div>
        </Section>
      )}
      <PrimaryButton onClick={() => onAskAgain(plan)} className="!from-pink-300 !to-fuchsia-400 shadow-pink-500/30">
        I’m ready — ask me again! 🐾
      </PrimaryButton>
    </div>
  );
}

export function RemedyPanel({ plans, slug, onAskAgain }: { plans: RemedyPlan[]; slug: string; onAskAgain: (plan: RemedyPlan) => void }) {
  const [tab, setTab] = useState(0);
  const plan = plans[Math.min(tab, plans.length - 1)];
  if (!plan) return null;
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="relative z-[1] flex flex-col gap-3">
      {plans.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Gaps to fix">
          {plans.map((p, i) => (
            <button
              key={p.conceptId}
              type="button"
              role="tab"
              aria-selected={i === tab}
              onClick={() => setTab(i)}
              className={cx('shrink-0 rounded-full px-3 py-1.5 text-xs font-bold', i === tab ? 'bg-pink-300 text-[#4b1f3f]' : 'bg-white/10 text-white/80')}
            >
              {p.status === 'wrong' ? '🙀' : '💭'} Gap {i + 1}
            </button>
          ))}
        </div>
      )}
      <PlanView key={plan.conceptId} plan={plan} onAskAgain={onAskAgain} slug={slug} />
    </motion.div>
  );
}
