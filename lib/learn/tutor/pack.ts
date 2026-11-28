// Deterministic "Teach Valko" pack: mode, concepts, Valko's questions,
// follow-ups per concept, misconceptions and a field manual — all grounded
// in the lesson material. Gemini (llm.ts) can enrich it; this always works.

import { buildConcepts, conceptId, overlap, pickFocus, stepConcepts } from './concepts';
import { choosePhrase, isFingerspelling, SIGN_BY_ID, signsInMaterial, signTask, spellTask } from './signs';
import { canon, hash, numbers, tokens, truncate } from './text';
import type {
  FieldManualItem,
  Misconception,
  SequenceTask,
  Tile,
  TutorConcept,
  TutorMaterial,
  TutorMode,
  TutorPack,
  TutorQuestion,
} from './types';

export const PACK_VERSION = 1;

const STEP_EMOJI: [RegExp, string][] = [
  [/danger|safe|hazard/i, '⚠️'],
  [/respon|awake|shout|tap/i, '👀'],
  [/breath|airway/i, '💨'],
  [/call|911|112|emergency|ambulance|phone/i, '📞'],
  [/compress|push|chest|press/i, '🫀'],
  [/aed|defibrillat|shock/i, '⚡'],
  [/back blow|slap/i, '🖐️'],
  [/thrust|abdom|heimlich|fist/i, '✊'],
  [/recoil|release/i, '↩️'],
  [/head|tilt|chin/i, '🙆'],
  [/position|lay|lie|recovery/i, '🛌'],
  [/water|drink/i, '💧'],
  [/leg|lift/i, '🦵'],
  [/wait|watch|monitor|until/i, '⏳'],
  [/write|plan|idea/i, '📝'],
  [/test|check|verify/i, '✅'],
  [/prompt|ask|claude|ai\b/i, '💬'],
  [/code|build|app/i, '🛠️'],
  [/draw|sketch|line|shape/i, '✏️'],
];

export function stepEmoji(text: string, i: number): string {
  return STEP_EMOJI.find(([re]) => re.test(text))?.[1] ?? ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣'][i % 8];
}

const STEPWORD = /^(first|then|next|after|finally|now|step|call|check|place|push|press|give|put|open|start|stop|tilt|lift|use|write|add|ask|make|keep|let|lean|stand|hold|repeat|look|choose|pick|draw|test)\b/i;

/** Ordered steps for a procedure: the lesson's order-steps item, else step-like key points. */
export function stepsFrom(m: TutorMaterial): string[] {
  if (m.steps && m.steps.length >= 3) return m.steps.slice(0, 7);
  const stepLike = m.keyPoints.filter((k) => STEPWORD.test(k.trim()));
  return stepLike.length >= 3 ? stepLike.slice(0, 6) : [];
}

export function modeFor(m: TutorMaterial): TutorMode {
  if (m.category === 'sign-language') return 'emoji';
  if (m.category === 'first-aid' && stepsFrom(m).length >= 3) return 'steps';
  return 'explain';
}

/** Checkpoint distractors become known misconceptions. */
export function misconceptionsFrom(m: TutorMaterial, concepts: TutorConcept[]): Misconception[] {
  const out: Misconception[] = [];
  for (const c of m.checkpoints) {
    if (!c.wrong?.length) continue;
    const linked = concepts
      .map((k) => ({ k, s: overlap(k.text, `${c.prompt} ${c.answer}`) }))
      .sort((a, b) => b.s - a.s)[0];
    for (const w of c.wrong.slice(0, 3)) {
      if (w.length < 4 || /all of|none of|both/i.test(w)) continue;
      out.push({
        triggers: [w],
        wrong: w,
        correct: c.answer,
        why: c.explanation ? truncate(c.explanation, 160) : `the lesson's answer to “${truncate(c.prompt, 70)}” is “${truncate(c.answer, 70)}”`,
        ...(linked && linked.s >= 0.34 ? { conceptId: linked.k.id } : {}),
      });
    }
  }
  return out.slice(0, 12);
}

/** Readable key words of a concept ("chest", "recoil"). */
export function conceptTerms(c: TutorConcept, n = 2): string[] {
  const toks = tokens(c.text).filter((t) => !t.stop);
  const out: string[] = [];
  // Keyword groups are ordered by salience; take the matching word as written.
  for (const g of c.keywords) {
    const t = toks.find((x) => g.includes(x.canon));
    if (t && !out.includes(t.raw)) out.push(t.raw);
    if (out.length >= n) break;
  }
  return out;
}

function scenario(m: TutorMaterial): string {
  const t = m.skillTitle;
  switch (m.category) {
    case 'first-aid':
      return 'Someone at the pool just collapsed and I’m panicking 😿 What do I do?';
    case 'programming':
      return 'I want to make a glowing heart app with Claude 💖✨ How do I start, and how should my prompt look?';
    case 'ai':
      return 'I want Claude to make me a glowing heart drawing 💖 How should my prompt look?';
    case 'drawing':
      return 'I want to draw a cute fish 🐟 but it looks flat and wobbly. What should I do?';
    case 'productivity':
      return `I want to get good at ${t.toLowerCase()} but I keep messing up 😿 How does it work?`;
    default:
      return `I keep hearing about “${t}” but I don’t get it 😵‍💫`;
  }
}

function explainFollowUp(c: TutorConcept, i: number): TutorQuestion {
  const terms = conceptTerms(c);
  const nums = numbers(c.text).filter((n) => n.lo > 1 || n.unit);
  const about = terms.length ? terms.map((t) => `“${t}”`).join(' and ') : 'this part';
  const variants = [
    `Okay okay, one more try! 🐾 {name}, what’s the deal with ${about}? What do you do, and why does it matter?`,
    `Hmm, I’m still fuzzy on ${about}, {name} 🥺 Can you explain it to me differently — like I’m a sleepy kitten?`,
    `Pretend I’m about to do it right now, {name}! What exactly should I do about ${about}? 💭`,
  ];
  return {
    id: `fu-${c.id}`,
    mode: 'explain',
    ask: nums.length ? `${variants[i % variants.length]} (Valko wants the exact number too!)` : variants[i % variants.length],
    focus: [c.id],
  };
}

const SPELL_WORDS = ['CAT', 'DOG', 'SUN', 'FISH', 'LOVE', 'HI', 'YES', 'MOM', 'BOX', 'ZOO', 'JAM', 'QUIZ', 'KIWI', 'WAVE', 'PUP', 'GEM', 'VAN', 'RED', 'TOY', 'NAP'];

function emojiPack(m: TutorMaterial, seed: string): Pick<TutorPack, 'concepts' | 'main' | 'followUps'> {
  const text = `${m.skillTitle} ${m.keyPoints.join(' ')} ${m.checkpoints.map((c) => `${c.prompt} ${c.answer}`).join(' ')}`;
  if (isFingerspelling(`${m.skillSlug} ${m.skillTitle}`)) {
    const task = spellTask('VALKO', seed);
    const concepts: TutorConcept[] = [...new Set(task.expected)].map((id) => ({
      id,
      text: `${id.slice(7)}: ${task.palette.find((t) => t.id === id)?.label ?? ''}`,
      keywords: [],
    }));
    const followUps: Record<string, TutorQuestion> = {};
    for (const c of concepts) {
      const L = c.id.slice(7);
      const w = SPELL_WORDS.find((x) => x.includes(L)) ?? L;
      followUps[c.id] = {
        id: `fu-${c.id}`,
        mode: 'emoji',
        ask: `Ooh, the letter ${L} confuses me 🙀 {name}, can you fingerspell “${w}” for me?`,
        focus: [c.id],
        sequence: spellTask(w, `${seed}:${L}`),
      };
    }
    return {
      concepts,
      main: {
        id: 'main',
        mode: 'emoji',
        ask: '{name}! Can you help me? 🥺 How do I fingerspell my name, V-A-L-K-O? Pick the handshapes in order!',
        focus: concepts.map((c) => c.id),
        sequence: task,
        hint: 'Tap the handshapes in order. Tap one in your answer to take it back.',
      },
      followUps,
    };
  }
  const taught = signsInMaterial(text);
  const p = choosePhrase(taught, seed);
  const task = signTask(p.phrase, p.seq, p.alts, seed) as SequenceTask;
  return signConcepts(task, p.phrase, seed, (c) => c);
}

/** Concepts + follow-ups for a sign-phrase task. */
export function signConcepts(task: SequenceTask, phrase: string, seed: string, wrap: (q: TutorQuestion) => TutorQuestion): Pick<TutorPack, 'concepts' | 'main' | 'followUps'> {
  const concepts: TutorConcept[] = task.expected.map((id) => {
    const s = SIGN_BY_ID.get(id);
    return { id, text: s ? `${s.gloss}: ${s.motion}` : id, keywords: [] };
  });
  const followUps: Record<string, TutorQuestion> = {};
  for (const c of concepts) {
    const s = SIGN_BY_ID.get(c.id);
    const other = choosePhrase([c.id], `${seed}:${c.id}`, [phrase]);
    const useOther = other.seq.includes(c.id);
    const t = useOther ? signTask(other.phrase, other.seq, other.alts, `${seed}:${c.id}`) : signTask(s?.gloss ?? c.id, [c.id], [], `${seed}:${c.id}`);
    if (!t) continue;
    followUps[c.id] = wrap({
      id: `fu-${c.id}`,
      mode: 'emoji',
      ask: useOther
        ? `Wait, I mix up ${s?.gloss ?? 'that sign'} 🙈 {name}, how would I sign “${other.phrase}”?`
        : `Show me just ${s?.gloss ?? 'that sign'} again, {name}? 🥺 Which handshape is it?`,
      focus: [c.id],
      sequence: t,
    });
  }
  return {
    concepts,
    main: wrap({
      id: 'main',
      mode: 'emoji',
      ask: `{name}! Can you help me? 🥺 How do I say “${phrase}” in ASL? Put the signs in order!`,
      focus: concepts.map((c) => c.id),
      sequence: task,
      hint: 'Tiles show the handshape and movement. Tap them in order; tap your answer to undo.',
    }),
    followUps,
  };
}

function stepsPack(m: TutorMaterial, seed: string, misconceptions: Misconception[]): Pick<TutorPack, 'concepts' | 'main' | 'followUps'> {
  const steps = stepsFrom(m);
  const concepts = stepConcepts(steps, m);
  const tiles: Tile[] = concepts.map((c, i) => ({ id: c.id, emoji: stepEmoji(c.text, i), label: c.text }));
  const distractors: Tile[] = misconceptions.slice(0, 2).map((x, i) => ({ id: `x${i + 1}`, emoji: stepEmoji(x.wrong, 9 + i), label: x.wrong }));
  const shuffle = <T,>(a: T[], s: string) => a.map((x, i) => ({ x, h: hash(`${s}${i}`) })).sort((p, q) => p.h - q.h).map((v) => v.x);
  const task: SequenceTask = {
    phrase: m.skillTitle,
    palette: shuffle([...tiles, ...distractors], seed),
    expected: concepts.map((c) => c.id),
    alternatives: [],
  };
  const followUps: Record<string, TutorQuestion> = {};
  concepts.forEach((c, i) => {
    const lo = Math.max(0, Math.min(i - 1, concepts.length - 3));
    const window = concepts.slice(lo, lo + 3);
    const sub = tiles.filter((t) => window.some((w) => w.id === t.id));
    followUps[c.id] = {
      id: `fu-${c.id}`,
      mode: 'steps',
      ask: `Wait, I always mix up this part 🙀 {name}, what’s the right order here?`,
      focus: window.map((w) => w.id),
      sequence: {
        phrase: m.skillTitle,
        palette: shuffle([...sub, ...distractors.slice(0, 1)], `${seed}:${c.id}`),
        expected: window.map((w) => w.id),
        alternatives: [],
      },
    };
  });
  return {
    concepts,
    main: {
      id: 'main',
      mode: 'steps',
      ask: `{name}! Can you help me? 🥺 ${scenario(m)} Put the steps in the right order — careful, some cards are traps!`,
      focus: concepts.map((c) => c.id),
      sequence: task,
      hint: 'Tap the steps in order. Leave out the ones you should NOT do.',
    },
    followUps,
  };
}

export function fieldManualFrom(m: TutorMaterial, concepts: TutorConcept[], misconceptions: Misconception[]): FieldManualItem[] {
  const out: FieldManualItem[] = [];
  const seen = new Set<string>();
  for (const x of misconceptions) {
    if (seen.has(x.correct)) continue;
    seen.add(x.correct);
    out.push({ mistake: x.wrong, fix: x.correct, why: x.why });
    if (out.length >= 3) break;
  }
  for (const c of concepts) {
    if (out.length >= 5) break;
    if (/[A-Z ]+:/.test(c.text.slice(0, 14)) && m.category === 'sign-language') {
      out.push({ mistake: `Mixing up ${c.text.split(':')[0]}`, fix: c.text.split(':').slice(1).join(':').trim(), why: 'the handshape and movement are what make the sign' });
      continue;
    }
    const neg = tokens(c.text).some((t) => t.neg);
    const nums = numbers(c.text).filter((n) => n.lo > 1 || n.unit);
    const terms = conceptTerms(c);
    out.push({
      mistake: neg ? `Doing the opposite of: “${truncate(c.text, 70)}”` : nums.length ? `Getting the numbers wrong (${terms.join(', ') || 'amounts'})` : `Skipping ${terms.length ? terms.join(' / ') : 'this step'}`,
      fix: c.text,
      why: c.explanation ? truncate(c.explanation, 150) : 'the lesson calls this out as a key point',
    });
  }
  return out;
}

/** The deterministic pack. */
export function buildPack(m: TutorMaterial, mode: TutorMode = modeFor(m)): TutorPack {
  const seed = `${m.skillSlug}:${m.video.youtubeId}`;
  const baseConcepts = buildConcepts(m);
  const misconceptions = misconceptionsFrom(m, baseConcepts);
  let core: Pick<TutorPack, 'concepts' | 'main' | 'followUps'>;
  if (mode === 'emoji') core = emojiPack(m, seed);
  else if (mode === 'steps' && stepsFrom(m).length >= 3) core = stepsPack(m, seed, misconceptions);
  else {
    const focus = pickFocus(baseConcepts);
    const followUps: Record<string, TutorQuestion> = {};
    baseConcepts.forEach((c, i) => {
      followUps[c.id] = explainFollowUp(c, i);
    });
    core = {
      concepts: baseConcepts,
      main: {
        id: 'main',
        mode: 'explain',
        ask: `{name}! Can you help me? 🥺 ${scenario(m)} Explain it in your own words — like you’re teaching a tiny cat!`,
        focus,
        hint: `Valko is listening for ${focus.length} big ideas from the lesson.`,
      },
      followUps,
    };
  }
  const actualMode = core.main.mode;
  return {
    version: PACK_VERSION,
    skillSlug: m.skillSlug,
    skillTitle: m.skillTitle,
    videoId: m.video.youtubeId,
    mode: actualMode,
    ...core,
    stretch: {
      ask: `You did it!! 🎉 Last tiny one, {name}: what mistakes could someone make with ${m.skillTitle.toLowerCase()} — and how would they avoid them?`,
    },
    fieldManual: fieldManualFrom(m, actualMode === 'explain' ? baseConcepts : [...core.concepts, ...baseConcepts], misconceptions),
    misconceptions,
    engine: 'quick',
  };
}

/** Grade the stretch answer: did they name real mistakes from the field manual? */
export function stretchCoverage(answer: string, manual: FieldManualItem[]): { matched: number; total: number } {
  const said = new Set(tokens(answer).filter((t) => !t.stop).map((t) => t.canon));
  let matched = 0;
  for (const item of manual) {
    const words = tokens(`${item.mistake} ${item.fix}`).filter((t) => !t.stop && t.raw.length > 3).map((t) => t.canon);
    if (words.some((w) => said.has(w))) matched++;
  }
  return { matched, total: manual.length };
}

export { canon, conceptId };
