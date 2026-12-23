import type { RootSegment, Vec3 } from '../schema/timeline.ts';
import { clamp, lastAt, lerp, lerp3, smooth, wrapAngle } from './math.ts';

export interface FootState {
  pos: Vec3;
  yaw: number;
  planted: boolean;
}
export interface RootState {
  pos: Vec3;
  yaw: number;
  bob: number;
  swing: number;
  walking: number;
  lean: number;
  footL: FootState;
  footR: FootState;
}

type Walk = Extract<RootSegment, { kind: 'walk' }>;
export const walkLength = (s: { from: Vec3; to: Vec3 }) =>
  Math.hypot(s.to[0] - s.from[0], s.to[2] - s.from[2]);

const RAMP = 0.22;
/** Seconds to cover a distance at a cruising speed, allowing for the ramps at both ends. */
export const walkDuration = (length: number, speed: number) => length / (speed * (1 - RAMP));
/** Distance fraction covered at time fraction u: accelerate, cruise, brake. */
export function travel(u: number): number {
  const x = clamp(u);
  const v = 1 / (1 - RAMP);
  if (x < RAMP) return (v * x * x) / (2 * RAMP);
  if (x > 1 - RAMP) return 1 - (v * (1 - x) ** 2) / (2 * RAMP);
  return v * (x - RAMP / 2);
}

interface Swing {
  from: number;
  to: number;
  begin: number;
  end: number;
}
/**
 * Steps along the path, in distance units. Feet alternate and each swing begins exactly when the other foot lands,
 * so one foot is always planted. The first step is a half swing from standing and the last one closes the stance.
 */
export function swings(length: number, stride: number, foot: 'L' | 'R'): Swing[] {
  const steps = Math.max(2, Math.round(length / (stride / 2)));
  const step = length / steps;
  const out: Swing[] = [];
  let at = 0;
  for (let i = 1; i <= steps + 1; i++) {
    if ((i % 2 === 1) !== (foot === 'L')) continue;
    const to = Math.min(i, steps) * step;
    out.push({ from: at, to, begin: Math.max(0, i - 1.5) * step, end: Math.min(steps, i - 0.5) * step });
    at = to;
  }
  return out;
}

/** Outside its swings a foot is locked to the floor. */
function footAlong(s: number, all: Swing[]): { s: number; lift: number; planted: boolean } {
  let at = 0;
  for (const w of all) {
    if (s <= w.begin) break;
    if (s < w.end) {
      const f = (s - w.begin) / (w.end - w.begin);
      return { s: lerp(w.from, w.to, smooth(f)), lift: Math.sin(Math.PI * f), planted: false };
    }
    at = w.to;
  }
  return { s: at, lift: 0, planted: true };
}

/** Times at which feet land during a walk, used for footstep Foley. */
export function footfalls(seg: Walk): number[] {
  const len = walkLength(seg);
  const out: number[] = [];
  for (const foot of ['L', 'R'] as const) {
    for (const { end: at } of swings(len, seg.stride, foot)) {
      let lo = 0;
      let hi = 1;
      for (let k = 0; k < 40; k++) {
        const m = (lo + hi) / 2;
        if (travel(m) * len < at) lo = m;
        else hi = m;
      }
      out.push(seg.t + lo * (seg.end - seg.t));
    }
  }
  return out.sort((a, b) => a - b);
}

const beside = (pos: Vec3, yaw: number, side: number): Vec3 => [
  pos[0] + Math.cos(yaw) * side,
  pos[1],
  pos[2] - Math.sin(yaw) * side,
];

/** `hip` is half the distance between the feet. Local +x is the character's left when facing +z. */
export function rootAt(segments: RootSegment[], t: number, hip: number): RootState {
  const seg =
    segments[
      Math.max(
        0,
        lastAt(segments, t, (s) => s.t),
      )
    ];
  const foot = (pos: Vec3, yaw: number, side: number, lift = 0, planted = true): FootState => {
    const p = beside(pos, yaw, side);
    p[1] += lift;
    return { pos: p, yaw, planted };
  };
  if (
    seg.kind === 'place' ||
    (seg.kind === 'turn' && t >= seg.end) ||
    (seg.kind === 'walk' && t >= seg.end)
  ) {
    const pos = seg.kind === 'walk' ? seg.to : seg.pos;
    const yaw = seg.kind === 'turn' ? seg.yaw1 : seg.yaw;
    return {
      pos,
      yaw,
      bob: 0,
      swing: 0,
      walking: 0,
      lean: 0,
      footL: foot(pos, yaw, hip),
      footR: foot(pos, yaw, -hip),
    };
  }
  const u = clamp((t - seg.t) / (seg.end - seg.t));
  if (seg.kind === 'turn') {
    const d = wrapAngle(seg.yaw1 - seg.yaw0);
    const yaw = seg.yaw0 + d * smooth(u);
    const first = d > 0 ? 1 : -1;
    const side = (s: 1 | -1) => {
      const k = s === first ? clamp(u / 0.55) : clamp((u - 0.45) / 0.55);
      return foot(
        seg.pos,
        seg.yaw0 + d * smooth(k),
        s * hip,
        Math.sin(Math.PI * k) * 0.06 * Math.min(1, Math.abs(d)),
        k <= 0 || k >= 1,
      );
    };
    return {
      pos: seg.pos,
      yaw,
      bob: Math.sin(Math.PI * u) * 0.015,
      swing: 0,
      walking: 0,
      lean: 0,
      footL: side(1),
      footR: side(-1),
    };
  }
  const len = walkLength(seg);
  const s = travel(u) * len;
  const l = footAlong(s, swings(len, seg.stride, 'L'));
  const r = footAlong(s, swings(len, seg.stride, 'R'));
  const at = (d: number) => lerp3(seg.from, seg.to, len ? d / len : 0);
  const amount = Math.min(1, Math.min(u, 1 - u) / 0.12);
  return {
    pos: at(s),
    yaw: seg.yaw,
    bob: 0.028 * Math.max(l.lift, r.lift),
    swing: (l.s - r.s) / (seg.stride / 2),
    walking: smooth(amount),
    lean: 0.09 * smooth(amount),
    footL: foot(at(l.s), seg.yaw, hip, l.lift * 0.09, l.planted),
    footR: foot(at(r.s), seg.yaw, -hip, r.lift * 0.09, r.planted),
  };
}
