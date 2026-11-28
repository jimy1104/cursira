import type { Metadata } from 'next';
import { OceanDevStrip } from '@/components/learn/ocean/ocean-dev-strip';
import { DueCardsWidget } from '@/components/learn/tutor/review-deck';
import { DiveLinkButton } from '@/components/learn/ui/dive-button';
import { Reveal } from '@/components/learn/ui/reveal';
import { SkillCard } from '@/components/learn/ui/skill-card';
import { SAMPLE_SKILLS } from '@/lib/learn/skills';

export const metadata: Metadata = {
  title: 'Pick a skill',
};

const FEATURES = [
  {
    icon: '🎬',
    title: 'Only the clearest videos',
    text: 'Popular, praised and short.',
  },
  {
    icon: '🎮',
    title: 'Games, not grades',
    text: 'Riddles, matching and quick quizzes.',
  },
  {
    icon: '⏳',
    title: '1 hour to 3 days',
    text: 'Real skills, tiny time boxes.',
  },
];

export default function DeepDiveHome() {
  return (
    <div className="flex flex-col gap-8 sm:gap-10">
      <DueCardsWidget />
      <section className="flex flex-col gap-5">
        <Reveal>
          <p className="dd-chip w-fit">🌊 Your learning reef</p>
        </Reveal>
        <Reveal delay={0.05}>
          <h1 className="dd-display text-4xl font-bold leading-[1.05] sm:text-5xl lg:text-6xl">
            Learn any skill
            <br />
            <span className="bg-gradient-to-r from-[var(--dd-sun)] via-[var(--dd-orange)] to-[var(--dd-coral)] bg-clip-text text-transparent">
              in a single dive.
            </span>
          </h1>
        </Reveal>
        <Reveal delay={0.12}>
          <p className="max-w-2xl text-base leading-relaxed text-[var(--dd-muted)] sm:text-lg">
            Valko finds the best short video for what you want to learn, then
            turns it into games. Every right answer sends a wave across the
            ocean.
          </p>
        </Reveal>
        <Reveal delay={0.18} className="flex flex-wrap gap-3">
          <DiveLinkButton href="#skills" size="lg">
            Pick a skill <span aria-hidden="true">↓</span>
          </DiveLinkButton>
          <DiveLinkButton href="/duel" size="lg" variant="ghost">
            Challenge a friend <span aria-hidden="true">⚔️</span>
          </DiveLinkButton>
        </Reveal>
        <Reveal delay={0.24}>
          <ul className="grid gap-3 sm:grid-cols-3">
            {FEATURES.map((f) => (
              <li
                key={f.title}
                className="dd-glass flex items-center gap-3 rounded-2xl px-4 py-3"
              >
                <span aria-hidden="true" className="text-2xl">
                  {f.icon}
                </span>
                <span className="flex flex-col">
                  <span className="text-sm font-semibold">{f.title}</span>
                  <span className="text-xs text-[var(--dd-muted)]">
                    {f.text}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Reveal>
      </section>

      <OceanDevStrip />

      <section
        id="skills"
        aria-labelledby="skills-heading"
        className="flex scroll-mt-6 flex-col gap-4"
      >
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2
            id="skills-heading"
            className="dd-display text-2xl font-semibold sm:text-3xl"
          >
            Where do you want to dive?
          </h2>
          <p className="text-sm text-[var(--dd-muted)]">
            {SAMPLE_SKILLS.length} skills · more coming up from the deep
          </p>
        </div>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {SAMPLE_SKILLS.map((skill, i) => (
            <li key={skill.slug}>
              <SkillCard skill={skill} index={i} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
