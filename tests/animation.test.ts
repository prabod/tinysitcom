import { describe, expect, it } from 'vitest';
import { footfalls, rootAt, travel } from '../src/animation/locomotion.ts';
import { poseAt } from '../src/animation/pose.ts';
import type { PoseContext } from '../src/animation/types.ts';
import { MOUTH, mouthAt, phonesToCues, RHUBARB_MAP } from '../src/animation/visemes.ts';
import { CHARACTERS } from '../src/registry.ts';
import { type ActorTracks, type RootSegment, VISEMES } from '../src/schema/timeline.ts';
import { hashNoise, rng } from '../src/util/rng.ts';

const walk: RootSegment[] = [
  { kind: 'place', t: 0, end: 0, pos: [0, 0, 0], yaw: 0.4 },
  {
    kind: 'walk',
    t: 0.2,
    end: 2.2,
    from: [0, 0, 0],
    to: [Math.sin(0.4) * 1.7, 0, Math.cos(0.4) * 1.7],
    yaw: 0.4,
    stride: 0.62,
  },
];
const tracks = (o: Partial<ActorTracks> = {}): ActorTracks => ({
  root: [{ kind: 'place', t: 0, end: 0, pos: [0, 0, 0], yaw: 0 }],
  clips: [],
  emotions: [],
  gaze: [],
  mouth: [],
  words: [],
  blinks: [],
  freezes: [],
  holds: [],
  ...o,
});
const ctx: PoseContext = {
  actorId: 'wally',
  seed: 1,
  dims: CHARACTERS['wombat-v1'].dims,
  locate: () => [0, 1, 4],
};

describe('random numbers', () => {
  it('repeat for a seed and differ between seeds', () => {
    const a = rng(17);
    const b = rng(17);
    const c = rng(18);
    const take = (f: () => number) => Array.from({ length: 5 }, f);
    const x = take(a);
    expect(take(b)).toEqual(x);
    expect(take(c)).not.toEqual(x);
    expect(x.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(hashNoise(5, 900)).toBe(hashNoise(5, 900));
  });
});

describe('visemes', () => {
  it('maps every Rhubarb shape to a supported mouth', () => {
    for (const k of 'ABCDEFGHX') expect(VISEMES).toContain(RHUBARB_MAP[k]);
    expect(RHUBARB_MAP).toMatchObject({ A: 'closed', D: 'wide', F: 'rounded', X: 'rest' });
  });
  const phones = [
    ['m', 0.1, 0.2],
    ['ɑ', 0.2, 0.4],
    ['ː', 0.4, 0.45],
    ['p', 0.45, 0.55],
    [' ', 0.55, 1],
  ].map(([phone, start, end]) => ({ phone, start, end }) as { phone: string; start: number; end: number });
  const cues = phonesToCues(phones).map((c) => ({ ...c, amp: 1 }));
  it('is closed before speech, on labials and after; open on vowels', () => {
    expect(mouthAt(cues, 0).open).toBe(0);
    expect(mouthAt(cues, 0.15).open).toBeLessThan(0.01);
    expect(mouthAt(cues, 0.3).open).toBeCloseTo(MOUTH.wide.open, 2);
    expect(mouthAt(cues, 0.47).open).toBeLessThan(0.01);
    expect(mouthAt(cues, 0.9).open).toBe(0);
  });
  it('keeps very short labials and drops other slivers', () => {
    const c = phonesToCues([
      { phone: 'ɑ', start: 0, end: 0.2 },
      { phone: 'b', start: 0.2, end: 0.22 },
      { phone: 't', start: 0.22, end: 0.24 },
      { phone: 'ɑ', start: 0.24, end: 0.5 },
    ]);
    expect(c.map((x) => x.viseme)).toEqual(['wide', 'closed', 'wide']);
  });
  it('has no unmapped phone fall through silently', () => {
    expect(() => phonesToCues([{ phone: '¤', start: 0, end: 1 }])).toThrow(/No viseme mapping/);
  });
});

describe('locomotion', () => {
  it('covers the path smoothly', () => {
    expect(travel(0)).toBe(0);
    expect(travel(1)).toBe(1);
    for (let u = 0; u < 1; u += 0.01) expect(travel(u + 0.01)).toBeGreaterThan(travel(u));
  });
  it('never slides a planted foot', () => {
    for (const side of ['footL', 'footR'] as const) {
      let prev = rootAt(walk, 0, 0.18)[side];
      for (let t = 0; t < 2.5; t += 1 / 240) {
        const f = rootAt(walk, t, 0.18)[side];
        if (f.planted && prev.planted)
          expect(Math.hypot(f.pos[0] - prev.pos[0], f.pos[2] - prev.pos[2])).toBeLessThan(1e-9);
        prev = f;
      }
    }
  });
  it('always keeps a foot down, never below the floor', () => {
    for (let t = 0; t < 2.5; t += 1 / 120) {
      const r = rootAt(walk, t, 0.18);
      expect(r.footL.planted || r.footR.planted).toBe(true);
      expect(Math.min(r.footL.pos[1], r.footR.pos[1])).toBeGreaterThanOrEqual(0);
    }
  });
  it('lands footsteps during the walk', () => {
    const f = footfalls(walk[1] as Extract<RootSegment, { kind: 'walk' }>);
    expect(f.length).toBeGreaterThan(4);
    expect(f[0]).toBeGreaterThan(0.2);
    expect(f.at(-1)).toBeLessThanOrEqual(2.2);
  });
});

describe('pose layers', () => {
  it('run together without overwriting each other', () => {
    const t = 1;
    const p = poseAt(
      tracks({
        clips: [{ clip: 'gesture', variant: 'open', start: 0.5, end: 1.6, intensity: 1, sign: 1 }],
        emotions: [{ t: 0, emotion: 'annoyed', intensity: 1 }],
        mouth: [{ start: 0.8, end: 1.2, viseme: 'wide', amp: 1 }],
        gaze: [{ t: 0, target: 'x' }],
      }),
      t,
      { ...ctx, locate: () => [3, 1, 3] },
    );
    const idle = poseAt(tracks(), t, ctx);
    expect(p.mouth.open).toBeGreaterThan(0.9);
    expect(p.face.browAngle).toBeGreaterThan(0.3);
    expect(p.eyeYaw + p.headYaw).toBeGreaterThan(0.5);
    expect(p.handR.local[2]).toBeGreaterThan(idle.handR.local[2] + 0.3);
    expect(p.handL.local).toEqual(idle.handL.local);
  });
  it('freeze stops the body but not the eyes', () => {
    const tr = tracks({
      freezes: [{ start: 1, end: 3 }],
      gaze: [
        { t: 0, target: 'a' },
        { t: 1.5, target: 'b' },
      ],
    });
    const c = {
      ...ctx,
      locate: (n: string): [number, number, number] => (n === 'a' ? [0, 1, 4] : [4, 1, 2]),
    };
    const a = poseAt(tr, 1.2, c);
    const b = poseAt(tr, 2.5, c);
    expect(b.bob).toBe(a.bob);
    expect(b.sway).toBe(a.sway);
    expect(b.headYaw).toBeGreaterThan(a.headYaw + 0.2);
  });
  it('gives the same pose whatever was asked before', () => {
    const tr = tracks({ blinks: [0.9] });
    const a = poseAt(tr, 0.95, ctx);
    poseAt(tr, 9, ctx);
    poseAt(tr, 0.1, ctx);
    expect(poseAt(tr, 0.95, ctx)).toEqual(a);
  });
});
