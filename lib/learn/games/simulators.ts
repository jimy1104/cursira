// Simulators matched to a lesson by keywords.
// - CPR / first aid → our own CPR rhythm simulator.
// - Science topics → a PhET Interactive Simulation (University of Colorado
//   Boulder, https://phet.colorado.edu, CC-BY 4.0) embedded with attribution,
//   plus a guided mini-task and a check question.

import type { Lesson } from '../types';

export interface PhetSim {
  kind: 'phet';
  sim: string; // PhET slug, e.g. "ohms-law"
  title: string;
  keywords: string[];
  task: string;
  check: { prompt: string; options: string[]; answerIndex: number };
}

export interface CprSim {
  kind: 'cpr';
}

export type SimulatorSpec = PhetSim | CprSim;

export const PHET_SIMS: PhetSim[] = [
  {
    kind: 'phet',
    sim: 'circuit-construction-kit-dc',
    title: 'Circuit Construction Kit: DC',
    keywords: ['circuit', 'battery', 'bulb', 'electric', 'electricity', 'wire', 'series', 'parallel'],
    task: 'Build a loop with a battery, a wire and a light bulb. Then add a second bulb in series and watch the brightness.',
    check: {
      prompt: 'Adding a second bulb in series makes each bulb…',
      options: ['Dimmer', 'Brighter', 'Exactly the same', 'Explode'],
      answerIndex: 0,
    },
  },
  {
    kind: 'phet',
    sim: 'ohms-law',
    title: "Ohm's Law",
    keywords: ['ohm', 'resistance', 'voltage', 'current', 'resistor'],
    task: 'Keep the voltage fixed and slide the resistance up. Watch the size of the letter I (current).',
    check: {
      prompt: 'With the same voltage, more resistance gives…',
      options: ['Less current', 'More current', 'The same current', 'No voltage'],
      answerIndex: 0,
    },
  },
  {
    kind: 'phet',
    sim: 'forces-and-motion-basics',
    title: 'Forces and Motion: Basics',
    keywords: ['force', 'forces', 'motion', 'newton', 'push', 'friction', 'acceleration', 'net force'],
    task: 'In "Net Force", put two pullers on each side so the forces are equal, then press Go.',
    check: {
      prompt: 'When forces on both sides are equal, the cart…',
      options: ['Does not start moving', 'Speeds up to the left', 'Speeds up to the right', 'Flips over'],
      answerIndex: 0,
    },
  },
  {
    kind: 'phet',
    sim: 'wave-on-a-string',
    title: 'Wave on a String',
    keywords: ['wave', 'waves', 'frequency', 'amplitude', 'wavelength', 'oscillat'],
    task: 'Switch to "Oscillate" and raise the frequency. Look at how close the wave crests get.',
    check: {
      prompt: 'Higher frequency makes the wavelength…',
      options: ['Shorter', 'Longer', 'Unchanged', 'Disappear'],
      answerIndex: 0,
    },
  },
  {
    kind: 'phet',
    sim: 'energy-skate-park-basics',
    title: 'Energy Skate Park: Basics',
    keywords: ['energy', 'kinetic', 'potential', 'conservation', 'skate'],
    task: 'Drop the skater from the top of the ramp and open the energy pie chart.',
    check: {
      prompt: 'At the bottom of the ramp the skater has the most…',
      options: ['Kinetic energy', 'Potential energy', 'Thermal energy only', 'No energy'],
      answerIndex: 0,
    },
  },
  {
    kind: 'phet',
    sim: 'gravity-and-orbits',
    title: 'Gravity and Orbits',
    keywords: ['gravity', 'orbit', 'planet', 'moon', 'sun', 'solar'],
    task: 'Turn off gravity for a moment and watch the planet, then turn it back on.',
    check: {
      prompt: 'Without gravity the planet…',
      options: ['Flies off in a straight line', 'Keeps orbiting', 'Falls into the sun', 'Stops still'],
      answerIndex: 0,
    },
  },
  {
    kind: 'phet',
    sim: 'states-of-matter-basics',
    title: 'States of Matter: Basics',
    keywords: ['solid', 'liquid', 'gas', 'states of matter', 'melting', 'boiling', 'molecule'],
    task: 'Pick water as a solid, then heat it slowly until it becomes a liquid and a gas.',
    check: {
      prompt: 'When you heat the particles they…',
      options: ['Move faster', 'Move slower', 'Stop moving', 'Get bigger'],
      answerIndex: 0,
    },
  },
  {
    kind: 'phet',
    sim: 'ph-scale-basics',
    title: 'pH Scale: Basics',
    keywords: ['ph', 'acid', 'base', 'alkaline', 'acidic'],
    task: 'Test lemon juice, then add water and watch the pH meter.',
    check: {
      prompt: 'Adding water to an acid moves its pH…',
      options: ['Towards 7', 'Towards 0', 'Towards 14 and beyond', 'Nowhere'],
      answerIndex: 0,
    },
  },
  {
    kind: 'phet',
    sim: 'build-an-atom',
    title: 'Build an Atom',
    keywords: ['atom', 'proton', 'neutron', 'electron', 'element', 'ion'],
    task: 'Build an atom with 3 protons. Read the element name, then add electrons until the charge is 0.',
    check: {
      prompt: 'Which particle decides the element?',
      options: ['Protons', 'Electrons', 'Neutrons', 'Photons'],
      answerIndex: 0,
    },
  },
  {
    kind: 'phet',
    sim: 'projectile-motion',
    title: 'Projectile Motion',
    keywords: ['projectile', 'trajectory', 'launch', 'angle', 'cannon', 'parabola'],
    task: 'Fire the cannon at 30° and then at 60° with the same speed. Compare the landing points.',
    check: {
      prompt: 'With no air resistance, 30° and 60° land…',
      options: ['At the same distance', '30° much farther', '60° much farther', 'Never'],
      answerIndex: 0,
    },
  },
  {
    kind: 'phet',
    sim: 'gas-properties',
    title: 'Gas Properties',
    keywords: ['pressure', 'temperature', 'ideal gas', 'boyle', 'kelvin'],
    task: 'Pump in some gas, then heat the box while keeping the volume constant.',
    check: {
      prompt: 'Heating a gas in a fixed box makes the pressure…',
      options: ['Go up', 'Go down', 'Stay the same', 'Reach zero'],
      answerIndex: 0,
    },
  },
  {
    kind: 'phet',
    sim: 'density',
    title: 'Density',
    keywords: ['density', 'mass', 'volume', 'float', 'sink', 'buoyan'],
    task: 'Compare two blocks with the same mass but different volume. Which one floats?',
    check: {
      prompt: 'Objects less dense than water…',
      options: ['Float', 'Sink', 'Dissolve', 'Glow'],
      answerIndex: 0,
    },
  },
  {
    kind: 'phet',
    sim: 'faradays-law',
    title: "Faraday's Law",
    keywords: ['magnet', 'magnetic', 'induction', 'faraday', 'coil', 'generator'],
    task: 'Move the magnet in and out of the coil, first slowly, then fast.',
    check: {
      prompt: 'Moving the magnet faster makes the bulb…',
      options: ['Brighter', 'Dimmer', 'Switch off', 'Change colour'],
      answerIndex: 0,
    },
  },
  {
    kind: 'phet',
    sim: 'bending-light',
    title: 'Bending Light',
    keywords: ['light', 'refraction', 'reflection', 'lens', 'optics', 'prism'],
    task: 'Shine the laser from air into water at an angle and watch the beam bend.',
    check: {
      prompt: 'Entering water, the light beam bends…',
      options: ['Towards the normal', 'Away from the normal', 'Not at all', 'Backwards'],
      answerIndex: 0,
    },
  },
  {
    kind: 'phet',
    sim: 'natural-selection',
    title: 'Natural Selection',
    keywords: ['evolution', 'natural selection', 'mutation', 'gene', 'species', 'adaptation'],
    task: 'Add a brown-fur mutation and wolves in a snowy environment. Run a few generations.',
    check: {
      prompt: 'In the snow, wolves mostly catch bunnies with…',
      options: ['Brown fur', 'White fur', 'Long ears', 'Short teeth'],
      answerIndex: 0,
    },
  },
  {
    kind: 'phet',
    sim: 'pendulum-lab',
    title: 'Pendulum Lab',
    keywords: ['pendulum', 'period', 'swing', 'harmonic'],
    task: 'Make the string longer and time 10 swings again.',
    check: {
      prompt: 'A longer pendulum swings…',
      options: ['More slowly', 'Faster', 'At the same speed', 'Not at all'],
      answerIndex: 0,
    },
  },
  {
    kind: 'phet',
    sim: 'balloons-and-static-electricity',
    title: 'Balloons and Static Electricity',
    keywords: ['static', 'charge', 'balloon', 'electrostatic', 'coulomb'],
    task: 'Rub the balloon on the sweater, then bring it close to the wall.',
    check: {
      prompt: 'After rubbing, the balloon is attracted to the wall because…',
      options: ['Opposite charges attract', 'Like charges attract', 'Gravity', 'Magnetism'],
      answerIndex: 0,
    },
  },
  {
    kind: 'phet',
    sim: 'fractions-intro',
    title: 'Fractions: Intro',
    keywords: ['fraction', 'numerator', 'denominator'],
    task: 'Show 3/4 with a pie, then the same amount with a bar.',
    check: {
      prompt: 'In 3/4, the 4 tells you…',
      options: ['How many equal parts the whole has', 'How many parts you take', 'The answer', 'Nothing'],
      answerIndex: 0,
    },
  },
];

function haystack(lesson: Lesson, title = ''): string {
  return [
    lesson.skillSlug.replace(/-/g, ' '),
    title,
    lesson.video?.title ?? '',
    ...lesson.keyPoints,
  ]
    .join(' ')
    .toLowerCase();
}

const CPR_WORDS = ['cpr', 'first aid', 'first-aid', 'compression', 'resuscitat', 'aed', 'defibrillat', 'cardiac'];

/** Best simulator for a lesson, or null when none fits. */
export function pickSimulator(lesson: Lesson, title = ''): SimulatorSpec | null {
  const text = haystack(lesson, title);
  if (CPR_WORDS.some((w) => text.includes(w))) return { kind: 'cpr' };
  let best: PhetSim | null = null;
  let bestScore = 0;
  for (const sim of PHET_SIMS) {
    const score = sim.keywords.filter((k) =>
      new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(text),
    ).length;
    if (score > bestScore) {
      best = sim;
      bestScore = score;
    }
  }
  // Need two hits (or one in the slug/title) to avoid false positives.
  if (!best) return null;
  const head = `${lesson.skillSlug.replace(/-/g, ' ')} ${title}`.toLowerCase();
  const strong = best.keywords.some((k) => head.includes(k));
  return bestScore >= 2 || strong ? best : null;
}

export function phetUrl(sim: string): string {
  return `https://phet.colorado.edu/sims/html/${sim}/latest/${sim}_all.html`;
}
