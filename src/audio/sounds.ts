/**
 * Sound effects, synthesised from noise and decaying partials. There are no recordings, so nothing to license.
 * Add an entry here and episodes, props and actions can play it.
 */
import { rng, seedFrom } from '../util/rng.ts';
import { filterNoise, type Generator, hit, make, ring, SR } from './synth.ts';

export interface Sound {
  description: string;
  /** Level in the mix, before any per-event gain. */
  gainDb: number;
  /** Makes the samples. `seconds` is only set for loops; `r` is a seeded random source. */
  generate: Generator;
}

const DEFINITIONS = {
  step: {
    description: 'Soft footstep.',
    gainDb: -17,
    generate: (_, r) => {
      const n = filterNoise(SR * 0.16, r, 90, 700);
      const k = 0.9 + r() * 0.2;
      return make(
        0.16,
        (t, i) =>
          (Math.sin(2 * Math.PI * (78 * k - 160 * t) * t) * 0.7 * Math.exp(-t * 38) +
            n[i] * 1.1 * Math.exp(-t * 45)) *
          0.8,
      );
    },
  },
  tin_pop: {
    description: 'Tin lid coming off.',
    gainDb: -7,
    generate: (_, r) => {
      const n = filterNoise(SR * 0.5, r, 1800, 7000);
      return make(
        0.5,
        (t, i) =>
          ring(t, [
            [920, 0.3, 16],
            [1490, 0.2, 20],
            [2360, 0.14, 24],
            [3710, 0.08, 30],
          ]) *
            0.8 +
          n[i] * (hit(t, 0, 60) * 1.3 + 0.25 * Math.exp(-(((t - 0.16) / 0.07) ** 2))) +
          Math.sin(2 * Math.PI * 210 * t) * 0.4 * Math.exp(-t * 50),
      );
    },
  },
  tin_set: {
    description: 'Tin or lid set down.',
    gainDb: -11,
    generate: (_, r) => {
      const n = filterNoise(SR * 0.4, r, 1200, 6000);
      return make(
        0.4,
        (t, i) =>
          ring(t, [
            [640, 0.32, 18],
            [1130, 0.24, 20],
            [1980, 0.14, 26],
            [3120, 0.07, 32],
          ]) *
            (1 + 0.5 * hit(t, 0.07, 30)) *
            0.8 +
          n[i] * (hit(t, 0, 80) + 0.4 * hit(t, 0.07, 90)),
      );
    },
  },
  mug_set: {
    description: 'Mug set down.',
    gainDb: -10,
    generate: (_, r) => {
      const n = filterNoise(SR * 0.3, r, 300, 3000);
      return make(
        0.3,
        (t, i) =>
          ring(t, [
            [1250, 0.2, 26],
            [2700, 0.12, 34],
            [310, 0.35, 40],
          ]) +
          n[i] * hit(t, 0, 90),
      );
    },
  },
  kettle_click: {
    description: 'Kettle switch.',
    gainDb: -3,
    generate: (_, r) => {
      const n = filterNoise(SR * 0.22, r, 900, 9000);
      return make(
        0.22,
        (t, i) =>
          n[i] * (hit(t, 0, 260) * 2.4 + hit(t, 0.028, 190) * 3) +
          ring(Math.max(0, t - 0.028), [
            [1850, 0.3, 90],
            [420, 0.4, 70],
          ]) *
            (t > 0.028 ? 1 : 0),
      );
    },
  },
  kettle_boil: {
    description: 'Kettle boiling. Loops.',
    gainDb: -21,
    generate: (s, r) => {
      const count = Math.round(s * SR);
      const hiss = filterNoise(count, r, 500, 3200);
      const low = filterNoise(count, r, 60, 420);
      const out = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const t = i / SR;
        out[i] =
          hiss[i] * 0.55 +
          low[i] * (0.9 + 0.5 * Math.sin(2 * Math.PI * 8.3 * t) * Math.sin(2 * Math.PI * 1.1 * t));
      }
      for (let b = 0; b < s * 17; b++) {
        const at = Math.floor(r() * count);
        const f = 260 + r() * 420;
        for (let i = 0; i < SR * 0.05 && at + i < count; i++) {
          const t = i / SR;
          out[at + i] += Math.sin(2 * Math.PI * (f + 2400 * t) * t) * Math.exp(-t * 90) * 0.22;
        }
      }
      return out;
    },
  },
  crunch: {
    description: 'Biscuit bite.',
    gainDb: -5,
    generate: (_, r) => {
      const n = filterNoise(SR * 0.42, r, 900, 6500);
      const hits = Array.from({ length: 11 }, () => [r() ** 1.4 * 0.3, 0.4 + r() * 0.9] as const);
      return make(0.42, (t, i) => n[i] * hits.reduce((s, [at, a]) => s + a * hit(t, at, 110), 0) * 1.5);
    },
  },
  slap: {
    description: 'Cartoon slap.',
    gainDb: -12,
    generate: (_, r) => {
      const n = filterNoise(SR * 0.3, r, 700, 7000);
      const body = filterNoise(SR * 0.3, r, 120, 900);
      return make(
        0.3,
        (t, i) => n[i] * (hit(t, 0, 85) * 2.6 + 0.5 * hit(t, 0.012, 40)) + body[i] * hit(t, 0, 45) * 1.4,
      );
    },
  },
  door: {
    description: 'Door opening or closing.',
    gainDb: -13,
    generate: (_, r) => {
      const n = filterNoise(SR * 0.6, r, 80, 900);
      return make(
        0.6,
        (t, i) =>
          n[i] * (hit(t, 0, 50) * 1.2 + 0.35 * Math.exp(-(((t - 0.25) / 0.14) ** 2))) +
          Math.sin(2 * Math.PI * (170 + 60 * t) * t + 3 * Math.sin(2 * Math.PI * 23 * t)) *
            0.07 *
            Math.exp(-(((t - 0.25) / 0.12) ** 2)) +
          ring(t, [[1400, 0.1, 60]]),
      );
    },
  },
  clock_tick: {
    description: 'One clock tick.',
    gainDb: -14,
    generate: (_, r) => {
      const n = filterNoise(SR * 0.08, r, 1500, 8000);
      return make(
        0.08,
        (t, i) =>
          n[i] * hit(t, 0, 320) * 1.6 +
          ring(t, [
            [2300, 0.22, 110],
            [980, 0.2, 90],
          ]),
      );
    },
  },
  whoosh: {
    description: 'Fast movement through air.',
    gainDb: -20,
    generate: (_, r) => {
      const n = filterNoise(SR * 0.3, r, 300, 2600);
      return make(0.3, (t, i) => n[i] * Math.sin((Math.PI * t) / 0.3) ** 2 * 0.9);
    },
  },
  blip: {
    description: 'Short rising tone.',
    gainDb: -12,
    generate: () => make(0.14, (t) => Math.sin(2 * Math.PI * (520 + 900 * t) * t) * 0.5 * Math.exp(-t * 22)),
  },
} satisfies Record<string, Sound>;

export type SoundId = keyof typeof DEFINITIONS;
export const SOUNDS: Record<SoundId, Sound> = DEFINITIONS;
export const SOUND_IDS = Object.keys(DEFINITIONS) as [SoundId, ...SoundId[]];

/** Render one sound at a fixed peak level. */
export function renderSound(id: SoundId, seed: number, seconds = 0): Float32Array {
  const s = SOUNDS[id].generate(seconds, rng(seedFrom(seed, id)));
  let peak = 0;
  for (const x of s) peak = Math.max(peak, Math.abs(x));
  return s.map((x) => (peak ? (x / peak) * 0.5 : 0));
}

/** Quiet office air: 50 Hz fridge hum (Australian mains) under soft noise. */
export function roomTone(samples: number, seed: number): Float32Array {
  const r = rng(seedFrom(seed, 'room'));
  const n = filterNoise(samples, r, 40, 900);
  for (let i = 0; i < samples; i++) {
    const t = i / SR;
    n[i] =
      n[i] * 0.5 +
      (Math.sin(2 * Math.PI * 50 * t) * 0.5 +
        Math.sin(2 * Math.PI * 100 * t) * 0.5 +
        Math.sin(2 * Math.PI * 150 * t) * 0.16) *
        0.16 *
        (1 + 0.15 * Math.sin(2 * Math.PI * 0.4 * t));
  }
  return n;
}
