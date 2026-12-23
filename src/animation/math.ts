import type { Vec3 } from '../schema/timeline.ts';
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, w: number) => a + (b - a) * w;
export const lerp3 = (a: Vec3, b: Vec3, w: number): Vec3 => [
  lerp(a[0], b[0], w),
  lerp(a[1], b[1], w),
  lerp(a[2], b[2], w),
];
export const smooth = (x: number) => {
  const c = clamp(x);
  return c * c * (3 - 2 * c);
};
/** Overshooting ease, for snappy cartoon poses. */
export const backOut = (x: number, k = 1.4) => {
  const c = clamp(x) - 1;
  return 1 + (k + 1) * c ** 3 + k * c ** 2;
};
export const deg = (d: number) => (d * Math.PI) / 180;
export const wrapAngle = (a: number) => {
  let x = (a + Math.PI) % (2 * Math.PI);
  if (x < 0) x += 2 * Math.PI;
  return x - Math.PI;
};
/** 0 -> 1 -> 0 with separate attack and release, in seconds. */
export function envelope(t: number, start: number, end: number, attack: number, release: number): number {
  if (t <= start || t >= end) return 0;
  const span = end - start;
  const scale = Math.min(1, span / (attack + release));
  return Math.min(smooth((t - start) / (attack * scale)), smooth((end - t) / (release * scale)));
}
/** Last element whose time is <= t (arrays are sorted). */
export function lastAt<T>(items: T[], t: number, time: (x: T) => number): number {
  let lo = 0;
  let hi = items.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (time(items[m]) <= t + 1e-9) {
      ans = m;
      lo = m + 1;
    } else hi = m - 1;
  }
  return ans;
}
