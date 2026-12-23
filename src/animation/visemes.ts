import type { MouthCue, Viseme } from '../schema/timeline.ts';
import type { PhoneTiming } from '../speech/types.ts';
import { lastAt, lerp, smooth } from './math.ts';

/** Parametric mouth: every viseme is a point in this space, so any two can be blended. */
export interface MouthShape {
  open: number;
  width: number;
  round: number;
  teeth: number;
  tongue: number;
}

export const MOUTH: Record<Viseme, MouthShape> = {
  rest: { open: 0, width: 0.62, round: 0, teeth: 0, tongue: 0 },
  closed: { open: 0, width: 0.54, round: 0, teeth: 0, tongue: 0 },
  small: { open: 0.36, width: 0.7, round: 0.3, teeth: 0.25, tongue: 0.3 },
  wide: { open: 1, width: 0.86, round: 0.35, teeth: 0.3, tongue: 0.6 },
  ao: { open: 0.8, width: 0.56, round: 0.85, teeth: 0.1, tongue: 0.45 },
  rounded: { open: 0.42, width: 0.32, round: 1, teeth: 0, tongue: 0 },
  teeth: { open: 0.3, width: 0.92, round: 0, teeth: 1, tongue: 0 },
  fv: { open: 0.16, width: 0.66, round: 0, teeth: 0.8, tongue: 0 },
  l: { open: 0.5, width: 0.66, round: 0.4, teeth: 0.3, tongue: 1 },
};

/** Rhubarb's Preston Blair style shapes -> supported states. */
export const RHUBARB_MAP: Record<string, Viseme> = {
  A: 'closed',
  B: 'teeth',
  C: 'small',
  D: 'wide',
  E: 'ao',
  F: 'rounded',
  G: 'fv',
  H: 'l',
  X: 'rest',
};

const PHONES: Record<string, Viseme[]> = {
  p: ['closed'],
  b: ['closed'],
  m: ['closed'],
  f: ['fv'],
  v: ['fv'],
  w: ['rounded'],
  u: ['rounded'],
  ʊ: ['rounded'],
  ɹ: ['rounded'],
  a: ['wide'],
  ɑ: ['wide'],
  æ: ['wide'],
  ʌ: ['wide'],
  ɒ: ['ao'],
  ɔ: ['ao'],
  o: ['ao'],
  I: ['wide', 'teeth'],
  A: ['small', 'teeth'],
  W: ['wide', 'rounded'],
  Y: ['ao', 'teeth'],
  Q: ['small', 'rounded'],
  O: ['ao', 'rounded'],
  ɛ: ['small'],
  e: ['small'],
  ə: ['small'],
  ɜ: ['small'],
  ɪ: ['small'],
  ᵊ: ['small'],
  h: ['small'],
  i: ['teeth'],
  j: ['teeth'],
  s: ['teeth'],
  z: ['teeth'],
  ʃ: ['teeth'],
  ʒ: ['teeth'],
  ʧ: ['teeth'],
  ʤ: ['teeth'],
  t: ['teeth'],
  d: ['teeth'],
  n: ['teeth'],
  k: ['small'],
  ɡ: ['small'],
  g: ['small'],
  ŋ: ['small'],
  l: ['l'],
  θ: ['l'],
  ð: ['l'],
};
const SILENT = new Set([' ', '.', ',', '!', '?', ';', ':', '—', '…']);

export interface RawCue {
  start: number;
  end: number;
  viseme: Viseme;
}

/** Synthesiser phones -> mouth cues. Stress marks join the next phone and length marks the previous one. */
export function phonesToCues(phones: PhoneTiming[]): RawCue[] {
  const out: RawCue[] = [];
  let pendingStart: number | null = null;
  for (const p of phones) {
    if (p.phone === 'ˈ' || p.phone === 'ˌ') {
      pendingStart ??= p.start;
      continue;
    }
    if (p.phone === 'ː') {
      if (out.length) out.at(-1)!.end = p.end;
      continue;
    }
    const start = pendingStart ?? p.start;
    pendingStart = null;
    if (SILENT.has(p.phone)) {
      out.push({ start, end: p.end, viseme: 'rest' });
      continue;
    }
    const shapes = PHONES[p.phone];
    if (!shapes) throw new Error(`No viseme mapping for phone "${p.phone}"`);
    const step = (p.end - start) / shapes.length;
    shapes.forEach((viseme, i) => out.push({ start: start + i * step, end: start + (i + 1) * step, viseme }));
  }
  return tidyCues(out);
}

/** Merge repeats, bridge word gaps too short to read as closed, and absorb slivers without losing labial closures. */
export function tidyCues(raw: RawCue[]): RawCue[] {
  const out: RawCue[] = [];
  for (const c of raw) {
    if (c.end - c.start < 1e-4) continue;
    const prev = out.at(-1);
    if (prev && c.viseme === 'rest' && c.end - c.start < 0.12) {
      prev.end = c.end;
      continue;
    }
    if (prev && prev.viseme === c.viseme) {
      prev.end = c.end;
      continue;
    }
    if (prev && c.end - c.start < 0.04 && c.viseme !== 'closed') {
      prev.end = c.end;
      continue;
    }
    out.push({ ...c, start: prev ? Math.max(c.start, prev.end) : c.start });
  }
  return out;
}

/** Interpolated mouth at time t. Transitions finish slightly ahead of the sound, as in hand animation. */
export function mouthAt(cues: MouthCue[], t: number): MouthShape {
  const LEAD = 0.045;
  const LAG = 0.012;
  const shape = (i: number): MouthShape => {
    const c = cues[i];
    if (!c) return MOUTH.rest;
    const m = MOUTH[c.viseme];
    return { ...m, open: m.open * c.amp };
  };
  const i = lastAt(cues, t + LEAD, (c) => c.start);
  if (i < 0) return MOUTH.rest;
  const cue = cues[i];
  if (t >= cue.end) {
    const w = smooth((t - cue.end) / 0.07);
    return blend(shape(i), MOUTH.rest, w);
  }
  const prev = i > 0 && cues[i - 1].end >= cue.start - 0.02 ? shape(i - 1) : MOUTH.rest;
  const lag = cue.viseme === 'closed' ? 0 : LAG;
  return blend(prev, shape(i), smooth((t - cue.start + LEAD) / (LEAD + lag)));
}

const blend = (a: MouthShape, b: MouthShape, w: number): MouthShape => ({
  open: lerp(a.open, b.open, w),
  width: lerp(a.width, b.width, w),
  round: lerp(a.round, b.round, w),
  teeth: lerp(a.teeth, b.teeth, w),
  tongue: lerp(a.tongue, b.tongue, w),
});
