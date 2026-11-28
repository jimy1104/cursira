'use client';

import { motion } from 'framer-motion';
import { useState } from 'react';
import { emitOcean } from '@/lib/learn/ocean-events';
import { CRITERIA, PROMPT_CHECKLIST, type ProjectReview } from '@/lib/learn/project/review';
import type { Lesson, Medal, Skill } from '@/lib/learn/types';
import { cx, GhostButton, GlassCard, PrimaryButton } from './glass';

const LEVEL = [
  { label: 'Missing', cls: 'bg-white/15', w: '8%' },
  { label: 'Needs work', cls: 'bg-amber-300', w: '38%' },
  { label: 'Good', cls: 'bg-sky-300', w: '70%' },
  { label: 'Strong', cls: 'bg-emerald-300', w: '100%' },
] as const;

function draftKey(slug: string) {
  return `cursito:project:${slug}`;
}

function loadDraft(slug: string): { idea: string; links: string; prompt: string } {
  try {
    const raw = window.localStorage.getItem(draftKey(slug));
    if (raw) return { idea: '', links: '', prompt: '', ...JSON.parse(raw) };
  } catch {
    // storage may be blocked
  }
  return { idea: '', links: '', prompt: '' };
}

export function ProjectStep({
  lesson,
  skill,
  onContinue,
}: {
  lesson: Lesson;
  skill: Skill;
  onContinue: () => void;
}) {
  const project = skill.project;
  const isArt = skill.category === 'drawing';
  const [draft, setDraft] = useState(() =>
    typeof window === 'undefined' ? { idea: '', links: '', prompt: '' } : loadDraft(skill.slug),
  );
  const [state, setState] = useState<
    | { status: 'idle' }
    | { status: 'sending' }
    | { status: 'error'; message: string }
    | { status: 'done'; review: ProjectReview; newMedals: Medal[] }
  >({ status: 'idle' });
  const [copied, setCopied] = useState(false);

  const update = (k: keyof typeof draft, v: string) => {
    const next = { ...draft, [k]: v };
    setDraft(next);
    try {
      window.localStorage.setItem(draftKey(skill.slug), JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const canSend = draft.idea.trim().length >= 3 || draft.prompt.trim().length >= 3;

  const submit = async () => {
    setState({ status: 'sending' });
    try {
      const res = await fetch('/api/project/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skillSlug: skill.slug,
          idea: draft.idea,
          links: draft.links.split(/\s*\n\s*|\s+(?=https?:\/\/)/).filter(Boolean),
          prompt: draft.prompt,
          keyPoints: lesson.keyPoints.slice(0, 8),
        }),
      });
      const data = (await res.json()) as { review?: ProjectReview; newMedals?: Medal[]; error?: string };
      if (!res.ok || !data.review) throw new Error(data.error ?? `HTTP ${res.status}`);
      setState({ status: 'done', review: data.review, newMedals: data.newMedals ?? [] });
      emitOcean('correct');
      window.setTimeout(() => document.getElementById('project-review')?.scrollIntoView({ behavior: 'smooth' }), 50);
    } catch (err) {
      setState({ status: 'error', message: (err as Error).message || 'Could not review right now.' });
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard blocked
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <GlassCard className="flex flex-col gap-2">
        <p className="inline-flex w-fit rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-cyan-100">
          Your turn
        </p>
        <h2 className="text-lg font-bold sm:text-xl">{project?.goal}</h2>
        <p className="text-sm text-white/75">
          <span className="font-semibold text-white">You'll hand in: </span>
          {project?.deliverable}
        </p>
      </GlassCard>

      <Tips lesson={lesson} isArt={isArt} />

      <GlassCard className="flex flex-col gap-4">
        <Field
          id="pj-idea"
          label={isArt ? '1. Your idea' : '1. Your app idea'}
          hint={isArt ? 'What will you draw, and for whom?' : 'What is it, who is it for, what problem does it solve?'}
          value={draft.idea}
          onChange={(v) => update('idea', v)}
          rows={3}
          placeholder={
            isArt
              ? 'A tiny knight sprite for my friend’s game, cute and readable at small size…'
              : 'A habit tracker for students who forget to drink water, with a streak counter…'
          }
        />
        <Field
          id="pj-links"
          label="2. Links & references you found"
          hint="One per line: apps, sites, images, videos you like."
          value={draft.links}
          onChange={(v) => update('links', v)}
          rows={3}
          placeholder={'https://dribbble.com/…\nhttps://github.com/…'}
        />
        <Field
          id="pj-prompt"
          label={isArt ? '3. Your plan or the prompt you would give an AI' : '3. The prompt you would give an AI to build it'}
          hint="Use the checklist above: goal, users, features, design, tech, constraints, examples."
          value={draft.prompt}
          onChange={(v) => update('prompt', v)}
          rows={7}
          placeholder={
            isArt
              ? 'Give me a step list to draw a 32×32 knight in Piskel: 4-colour palette, light from top-left…'
              : 'Build a habit tracker web app for students. Must have: add habit, daily check-off, streak. Dark mode, rounded cards. One HTML file with vanilla JS, saves to localStorage. No login…'
          }
        />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <GhostButton onClick={onContinue}>Skip for now</GhostButton>
          <PrimaryButton onClick={submit} disabled={!canSend || state.status === 'sending'}>
            {state.status === 'sending' ? 'Reviewing…' : 'Get feedback ✨'}
          </PrimaryButton>
        </div>
        {state.status === 'error' && (
          <p role="alert" className="text-sm text-amber-100">
            {state.message}
          </p>
        )}
      </GlassCard>

      {state.status === 'done' && (
        <motion.div id="project-review" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
          <GlassCard className="flex flex-col gap-4">
            <div>
              <h3 className="text-lg font-bold">Feedback on your plan</h3>
              <p className="text-sm text-white/75">{state.review.summary}</p>
            </div>
            {state.newMedals.length > 0 && (
              <p className="rounded-2xl border border-emerald-200/40 bg-emerald-300/15 px-3 py-2 text-sm font-semibold">
                {state.newMedals.map((m) => `${m.icon} New medal: ${m.title}`).join(' · ')}
              </p>
            )}
            <ul className="grid gap-2 sm:grid-cols-2">
              {state.review.criteria.map((c) => {
                const lv = LEVEL[c.level];
                return (
                  <li key={c.id} className="rounded-2xl border border-white/10 bg-white/5 p-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-sm font-semibold">{c.label}</p>
                      <p className="text-xs text-white/70">{lv.label}</p>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-white/10">
                      <div className={cx('h-full rounded-full', lv.cls)} style={{ width: lv.w }} />
                    </div>
                    <p className="mt-1.5 text-xs text-white/75">{c.note}</p>
                  </li>
                );
              })}
            </ul>
            {state.review.improvements.length > 0 && (
              <div>
                <p className="mb-1 text-sm font-semibold">Make it better</p>
                <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-white/85">
                  {state.review.improvements.map((i) => (
                    <li key={i}>{i}</li>
                  ))}
                </ul>
              </div>
            )}
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">Improved prompt</p>
                <GhostButton className="min-h-9 px-3 py-1 text-xs" onClick={() => copy(state.review.improvedPrompt)}>
                  {copied ? 'Copied ✓' : 'Copy'}
                </GhostButton>
              </div>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-2xl border border-white/10 bg-slate-950/50 p-3 text-xs leading-relaxed text-white/90">
                {state.review.improvedPrompt}
              </pre>
              {state.review.generator === 'deterministic' && (
                <p className="mt-1 text-xs text-white/55">Checklist review – fill in the [brackets] with your own details.</p>
              )}
            </div>
            <PrimaryButton className="self-end" onClick={onContinue}>
              Listen to the recap →
            </PrimaryButton>
          </GlassCard>
        </motion.div>
      )}
    </div>
  );
}

function Tips({ lesson, isArt }: { lesson: Lesson; isArt: boolean }) {
  const [open, setOpen] = useState(true);
  return (
    <GlassCard className="flex flex-col gap-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex items-center justify-between text-left"
      >
        <span className="text-base font-semibold">💡 What is a prompt, and how do I write a good one?</span>
        <span aria-hidden className="text-white/70">
          {open ? '▴' : '▾'}
        </span>
      </button>
      {open && (
        <div className="flex flex-col gap-3 text-sm text-white/85">
          <p>
            A <b>prompt</b> is the message you give an AI. The AI only knows what you tell it, so a good prompt is like a
            mini brief: {isArt ? 'what you want to make, the style, the tools and examples.' : 'what to build, for whom, how it should look, which tech, and what to leave out.'}{' '}
            Start small, then improve it step by step with feedback – just like in the video.
          </p>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {PROMPT_CHECKLIST.map((c) => (
              <li key={c.id} className="rounded-xl bg-white/5 px-3 py-2">
                <span className="font-semibold text-cyan-100">{c.label}: </span>
                <span className="text-white/70">{c.example}</span>
              </li>
            ))}
          </ul>
          {!!lesson.projectTips?.length && (
            <div>
              <p className="mb-1 font-semibold">From this lesson</p>
              <ul className="flex list-disc flex-col gap-1 pl-5 text-white/75">
                {lesson.projectTips.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-xs text-white/55">
            We'll review it on: {CRITERIA.map((c) => c.label.toLowerCase()).join(', ')}.
          </p>
        </div>
      )}
    </GlassCard>
  );
}

function Field({
  id,
  label,
  hint,
  value,
  onChange,
  rows,
  placeholder,
}: {
  id: string;
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  rows: number;
  placeholder: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <p className="text-xs text-white/60">{hint}</p>
      <textarea
        id={id}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full resize-y rounded-2xl border border-white/20 bg-slate-950/40 px-3 py-2 text-base text-white placeholder:text-white/35 focus:border-cyan-300 focus:outline-none sm:text-sm"
      />
    </div>
  );
}
