/** Building blocks for synthesised sound effects. */
import { SAMPLE_RATE } from './wav.ts';

export type Generator = (seconds: number, r: () => number) => Float32Array;
export const SR = SAMPLE_RATE;
/** Build a sound from a function of time and sample index. */
export const make = (seconds: number, f: (t: number, i: number) => number) =>
  Float32Array.from({ length: Math.round(seconds * SR) }, (_, i) => f(i / SR, i));

/** Noise limited to a soft band. */
export function filterNoise(n: number, r: () => number, low: number, high: number): Float32Array {
  // One-pole low-pass minus a lower one-pole gives a soft band.
  const a = 1 - Math.exp((-2 * Math.PI * high) / SR);
  const b = 1 - Math.exp((-2 * Math.PI * low) / SR);
  const out = new Float32Array(n);
  let x = 0;
  let y = 0;
  for (let i = 0; i < n; i++) {
    x += a * (r() * 2 - 1 - x);
    y += b * (x - y);
    out[i] = x - y;
  }
  return out;
}
/** Sum of decaying sine partials: [frequency, amplitude, decay]. */
export const ring = (t: number, partials: [number, number, number][]) =>
  partials.reduce((s, [f, amp, decay]) => s + Math.sin(2 * Math.PI * f * t) * amp * Math.exp(-t * decay), 0);
/** Instant attack at a given time, then exponential decay. */
export const hit = (t: number, at: number, decay: number) => (t < at ? 0 : Math.exp(-(t - at) * decay));
