/** Combines every animation layer into one pose. A pure function of the tracks and the time. */
import { clipFrame } from '../actions/define.ts';
import { CLIP_ANIMATORS } from '../actions/index.ts';
import type { ActorTracks } from '../schema/timeline.ts';
import { hashNoise, seedFrom } from '../util/rng.ts';
import { EMOTION_PRESETS, type EmotionPreset } from './emotions.ts';
import { rootAt } from './locomotion.ts';
import { backOut, clamp, envelope, lastAt, lerp, lerp3, smooth, wrapAngle } from './math.ts';
import { HOLD, holdingAt, type Pose, type PoseContext, REST } from './types.ts';
import { mouthAt } from './visemes.ts';

const PRESET_KEYS = Object.keys(EMOTION_PRESETS.neutral) as (keyof EmotionPreset)[];

function emotionAt(tr: ActorTracks, t: number): EmotionPreset {
  const scaled = (i: number): EmotionPreset => {
    if (i < 0) return EMOTION_PRESETS.neutral;
    const e = tr.emotions[i];
    return Object.fromEntries(
      PRESET_KEYS.map((k) => [
        k,
        lerp(EMOTION_PRESETS.neutral[k], EMOTION_PRESETS[e.emotion][k], e.intensity),
      ]),
    ) as unknown as EmotionPreset;
  };
  const i = lastAt(tr.emotions, t, (e) => e.t);
  if (i < 0) return EMOTION_PRESETS.neutral;
  const a = scaled(i - 1);
  const b = scaled(i);
  const w = backOut((t - tr.emotions[i].t) / 0.24, 1.1);
  return Object.fromEntries(PRESET_KEYS.map((k) => [k, lerp(a[k], b[k], w)])) as unknown as EmotionPreset;
}

export function poseAt(tr: ActorTracks, t: number, ctx: PoseContext): Pose {
  const seed = seedFrom(ctx.seed, ctx.actorId);
  const freeze = tr.freezes.find((f) => t >= f.start && t < f.end);
  /** Body clock: stops during a freeze while eyes and face stay live. */
  const tb = freeze ? freeze.start : t;
  const root = rootAt(tr.root, t, ctx.dims.hip);
  const e = emotionAt(tr, t);
  const phase = (seed % 1000) / 160;
  const breath = Math.sin(tb * 2.05 + phase);

  const p: Pose = {
    pos: root.pos,
    yaw: root.yaw,
    bob: root.bob + breath * 0.004,
    hipDrop: 0,
    lean: root.lean + e.lean,
    sway: Math.sin(tb * 0.83 + phase * 2) * 0.016 + root.swing * 0.05 * root.walking,
    twist: root.swing * -0.12 * root.walking,
    squash: breath * 0.008,
    headPitch: e.headPitch + breath * 0.008 - root.lean * 0.6,
    headYaw: 0,
    headRoll: e.headRoll + Math.sin(tb * 0.61 + phase) * 0.014,
    headForward: 0,
    handL: { local: [...REST], target: [0, 0, 0], reach: 0 },
    handR: { local: [...REST], target: [0, 0, 0], reach: 0 },
    footL: root.footL,
    footR: root.footR,
    feetForward: 0,
    face: {
      browL: e.browL,
      browR: e.browR,
      browAngle: e.browAngle,
      lid: e.lid,
      squint: e.squint,
      lidTilt: e.lidTilt,
      pupil: e.pupil,
      smile: e.smile,
    },
    eyeYaw: 0,
    eyePitch: 0,
    mouth: mouthAt(tr.mouth, t),
    ear: e.ear,
    crest: e.crest,
    tail: Math.sin(tb * 1.7 + phase) * 0.05,
  };
  // Occasional ear flick; the bucket index keeps it seekable.
  const bucket = Math.floor(tb / 2.3);
  const flickAt = bucket * 2.3 + hashNoise(seed, bucket) * 1.6;
  if (!freeze) p.ear += envelope(t, flickAt, flickAt + 0.22, 0.06, 0.12) * 0.5;

  // Arms: rest, swing while walking, or hold something.
  for (const hand of ['handL', 'handR'] as const) {
    const s = hand === 'handL' ? -1 : 1;
    p[hand].local[2] += root.swing * s * 0.42 * root.walking;
    p[hand].local[1] += breath * 0.012;
    const held = tr.holds.filter((h) => h.hand === hand);
    const i = lastAt(held, t, (h) => h.t);
    if (i >= 0) {
      const w = tr.root.some((s) => s.kind === 'place' && s.t === held[i].t)
        ? 1
        : smooth((t - held[i].t) / 0.35);
      const from = i > 0 && held[i - 1].prop ? HOLD : p[hand].local;
      p[hand].local = lerp3(from, held[i].prop ? HOLD : p[hand].local, w);
      if (held[i].prop) p[hand].local[1] += root.bob * 0.8 + breath * 0.01;
    }
  }

  let faceBrow = 0;
  for (const clip of tr.clips) {
    if (t < clip.start || t > clip.end) continue;
    // A clip already running when the body freezes stops with it. Later ones play as normal.
    const bodyTime = freeze && clip.start < freeze.start ? freeze.start : t;
    const animate = CLIP_ANIMATORS.get(clip.clip);
    if (!animate) throw new Error(`No animator for clip "${clip.clip}"`);
    animate(
      p,
      clipFrame(clip, bodyTime, {
        seed,
        locate: (target) => ctx.locate(target, t),
        held: (hand) => holdingAt(tr, hand, t),
        raiseBrows: (amount) => {
          faceBrow += amount;
        },
      }),
    );
  }

  // Speech body language: each word gives a small nod, sized by stress, so motion follows the voice instead of a fixed loop.
  if (!freeze)
    for (const [i, w] of tr.words.entries()) {
      if (t < w.start - 0.08 || t > w.end + 0.3) continue;
      const strength = w.emphasis
        ? 1
        : 0.18 + 0.42 * hashNoise(seed ^ 0x5bd1, i) * clamp((w.end - w.start) / 0.35, 0.3, 1);
      const hit = envelope(t, w.start - 0.07, w.end + 0.22, 0.12, 0.26) * strength;
      p.headPitch += 0.075 * hit;
      p.bob -= 0.007 * hit;
      p.lean += 0.018 * hit;
      p.headRoll += 0.045 * hit * (hashNoise(seed ^ 0x77, i) - 0.5) * 2;
      if (w.emphasis) faceBrow += 0.55 * hit;
    }
  p.face.browL = clamp(p.face.browL + faceBrow, -1, 1.15);
  p.face.browR = clamp(p.face.browR + faceBrow, -1, 1.15);

  // Gaze: eyes lead, the head follows part of the way.
  const aim = (target: string): [number, number] => {
    const at = ctx.locate(target, t);
    const scale = ctx.dims.height;
    const dx = at[0] - root.pos[0];
    const dz = at[2] - root.pos[2];
    const dy = at[1] - (root.pos[1] + ctx.dims.eyeHeight);
    // Side-eye limit: past about 60 degrees the pupils leave the visible face, so targets behind still read as a glance.
    return [
      clamp(wrapAngle(Math.atan2(dx, dz) - root.yaw), -1.05, 1.05),
      clamp(-Math.atan2(dy, Math.max(0.35 * scale, Math.hypot(dx, dz))), -0.5, 0.62),
    ];
  };
  const gi = lastAt(tr.gaze, t, (g) => g.t);
  if (gi >= 0) {
    const now = aim(tr.gaze[gi].target);
    const before = gi > 0 ? aim(tr.gaze[gi - 1].target) : now;
    const u = t - tr.gaze[gi].t;
    const head = smooth((u - 0.05) / 0.3);
    const eye = smooth(u / 0.11);
    const HEAD = 0.62;
    const hy = lerp(before[0], now[0], head) * HEAD;
    const hp = lerp(before[1], now[1], head) * HEAD;
    p.headYaw += hy;
    p.headPitch += hp;
    p.eyeYaw = clamp(lerp(before[0], now[0], eye) - hy, -0.62, 0.62);
    p.eyePitch = clamp(lerp(before[1], now[1], eye) - hp, -0.42, 0.42);
    // Lids follow the eyes when looking down.
    p.face.lid += Math.max(0, p.eyePitch) * 0.35;
  }
  // Tiny saccades keep held stares alive.
  const sb = Math.floor(t / 0.9);
  if (!freeze) {
    p.eyeYaw += (hashNoise(seed ^ 0x11, sb) - 0.5) * 0.045;
    p.eyePitch += (hashNoise(seed ^ 0x12, sb) - 0.5) * 0.03;
  }

  for (const b of tr.blinks) {
    if (t < b || t > b + 0.17) continue;
    const u = (t - b) / 0.17;
    p.face.lid = lerp(p.face.lid, 1, u < 0.35 ? smooth(u / 0.35) : 1 - smooth((u - 0.45) / 0.55));
  }
  return p;
}
