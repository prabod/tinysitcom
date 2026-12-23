/** Edits made to a finished line of speech: authored pauses, interruptions, and how loud each mouth shape is. */
import { clamp } from '../animation/math.ts';
import { SAMPLE_RATE } from '../audio/wav.ts';
import { bareWord } from '../schema/fields.ts';
import type { PreparedLine } from '../speech/service.ts';

/** Insert authored pauses as silence after a word, shifting everything later. Speech itself is untouched. */
export function applyPauses(line: PreparedLine, pauses: { afterWord: string; sec: number }[]): PreparedLine {
  let out = line;
  for (const p of pauses) {
    const i = out.words.findIndex((w) => bareWord(w.text) === bareWord(p.afterWord));
    const next = out.words[i + 1];
    if (i < 0) throw new Error(`Pause word "${p.afterWord}" was not found in the aligned speech`);
    const cut = next ? (out.words[i].end + next.start) / 2 : out.words[i].end;
    const at = Math.round(cut * SAMPLE_RATE);
    const n = Math.round(p.sec * SAMPLE_RATE);
    const d = n / SAMPLE_RATE;
    const samples = new Float32Array(out.samples.length + n);
    samples.set(out.samples.subarray(0, at));
    samples.set(out.samples.subarray(at), at + n);
    const f = 240;
    for (let k = 0; k < f; k++) {
      if (at - 1 - k >= 0) samples[at - 1 - k] *= k / f;
      if (at + n + k < samples.length) samples[at + n + k] *= k / f;
    }
    const move = <T extends { start: number; end: number }>(xs: T[]) =>
      xs.map((x) =>
        x.start >= cut - 1e-6
          ? { ...x, start: x.start + d, end: x.end + d }
          : x.end > cut
            ? { ...x, end: cut }
            : x,
      );
    out = { ...out, samples, words: move(out.words), cues: move(out.cues) };
  }
  return out;
}

/** Stop a line partway through its last word, for interruptions. */
export function applyCutOff(line: PreparedLine, shown: string): PreparedLine {
  const w = line.words.at(-1)!;
  const cut = w.start + Math.min(0.16, (w.end - w.start) * 0.5);
  const n = Math.round(cut * SAMPLE_RATE);
  const samples = line.samples.slice(0, n);
  const f = Math.min(n, 480);
  for (let k = 0; k < f; k++) samples[n - 1 - k] *= k / f;
  return {
    ...line,
    samples,
    words: [...line.words.slice(0, -1), { ...w, text: shown, end: n / SAMPLE_RATE }],
    cues: line.cues
      .filter((c) => c.start < cut - 1e-6)
      .map((c) => ({ ...c, end: Math.min(c.end, n / SAMPLE_RATE) })),
  };
}

/** Louder syllables open wider: per-cue level against the line's loud passages. */
export function cueLevel(x: Float32Array, start: number, end: number, ref: number): number {
  const a = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const b = Math.min(x.length, Math.ceil(end * SAMPLE_RATE));
  let e = 0;
  for (let i = a; i < b; i++) e += x[i] ** 2;
  return clamp(0.62 + 0.42 * (Math.sqrt(e / Math.max(1, b - a)) / ref), 0.62, 1.12);
}

/** Level that a line's loudest tenth reaches, over 20 ms windows. */
export function loudLevel(x: Float32Array): number {
  const n = 960;
  const w: number[] = [];
  for (let i = 0; i + n <= x.length; i += n) {
    let e = 0;
    for (let k = 0; k < n; k++) e += x[i + k] ** 2;
    w.push(Math.sqrt(e / n));
  }
  w.sort((a, b) => b - a);
  return w[Math.floor(w.length * 0.1)] ?? 0;
}
