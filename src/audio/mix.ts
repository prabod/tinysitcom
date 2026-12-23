import type { Timeline } from '../schema/timeline.ts';
import { seedFrom } from '../util/rng.ts';
import { renderSound, roomTone, SOUNDS } from './sounds.ts';

const db = (x: number) => 10 ** (x / 20);

/** Level of the loud parts of a line (20 ms windows, ignoring gaps), so quiet and loud voices can be matched. */
export function speechLevel(x: Float32Array): number {
  const n = 960;
  const w: number[] = [];
  for (let i = 0; i + n <= x.length; i += n) {
    let e = 0;
    for (let k = 0; k < n; k++) e += x[i + k] ** 2;
    w.push(Math.sqrt(e / n));
  }
  w.sort((a, b) => b - a);
  const loud = w.slice(0, Math.max(1, Math.ceil(w.length * 0.5)));
  return Math.sqrt(loud.reduce((s, v) => s + v * v, 0) / loud.length);
}

export interface Mix {
  speech: Float32Array;
  effects: Float32Array;
  full: Float32Array;
}

/** Sum speech, Foley and room tone at exact sample positions. */
export function mixTimeline(
  tl: Timeline,
  clips: Map<string, { samples: Float32Array; gainDb: number }>,
): Mix {
  const n = tl.totalSamples;
  const speech = new Float32Array(n);
  const effects = new Float32Array(n);
  const add = (to: Float32Array, x: Float32Array, at: number, gain: number) => {
    const o = Math.round(at * tl.sampleRate);
    for (let i = Math.max(0, -o); i < x.length && o + i < n; i++) to[o + i] += x[i] * gain;
  };
  for (const l of tl.lines) {
    const c = clips.get(l.audioKey);
    if (!c) throw new Error(`No audio for line ${l.id}`);
    add(speech, c.samples, l.start, (db(-19) / Math.max(1e-4, speechLevel(c.samples))) * db(c.gainDb));
  }
  tl.sfx.forEach((e, i) => {
    const x = renderSound(e.id, seedFrom(tl.seed, i), e.end ? e.end - e.t : 0);
    if (e.end) {
      const f = 4800;
      for (let k = 0; k < Math.min(f, x.length / 2); k++) {
        x[k] *= k / f;
        x[x.length - 1 - k] *= k / f;
      }
    }
    add(effects, x, e.t, db(SOUNDS[e.id].gainDb + e.gainDb));
  });
  const room = roomTone(n, tl.seed);
  const full = new Float32Array(n);
  const fade = Math.min(9600, n >> 2);
  for (let i = 0; i < n; i++) {
    effects[i] += room[i] * db(-33);
    full[i] = (speech[i] + effects[i]) * Math.min(1, (i + 1) / 480, (n - i) / fade);
  }
  return { speech, effects, full };
}
