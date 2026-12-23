/** Hand gestures. Add a variant to `VARIANTS` and episodes can use it straight away. */
import { z } from 'zod';
import { clamp, lerp3 } from '../animation/math.ts';
import { duration, hand, id } from '../schema/fields.ts';
import type { Hand, Vec3 } from '../schema/timeline.ts';
import { defineAction } from './define.ts';

interface GestureShape {
  /** Gesturing hand, relative to its shoulder in arm lengths: x outward, y up, z forward. */
  main: Vec3;
  /** Second hand, for two-handed gestures. */
  other?: Vec3;
  twist?: number;
  lean?: number;
  roll?: number;
  pitch?: number;
  brow?: number;
}
/** `elapsed` is seconds since the gesture began; `sway` is a small idle movement that differs per character. */
type GestureVariant = (elapsed: number, sway: number) => GestureShape;

const VARIANTS = {
  open: (_, sway) => ({ main: [0.5, -0.2 + sway, 0.68], twist: 0.08, lean: 0.03 }),
  point: () => ({ main: [0.05, 0.05, 1.0], twist: 0.16, lean: 0.06 }),
  chop: (elapsed) => ({
    main: [0.42, 0.06 + 0.16 * Math.cos(elapsed * 9) * Math.exp(-elapsed * 1.1), 0.82],
    lean: 0.07,
    pitch: 0.03,
  }),
  shrug: (_, sway) => ({
    main: [0.72, -0.12 + sway, 0.42],
    other: [0.72, -0.12 - sway, 0.42],
    roll: 0.09,
    brow: 0.6,
  }),
  hips: () => ({ main: [0.5, -0.62, -0.02], other: [0.5, -0.62, -0.02], lean: -0.04 }),
  raise: (_, sway) => ({ main: [0.22, 0.12 + sway * 0.6, 0.8], lean: -0.03, twist: -0.06 }),
  chin: () => ({ main: [-0.35, 0.14, 0.72], roll: 0.08 }),
} satisfies Record<string, GestureVariant>;

type VariantName = keyof typeof VARIANTS;
const VARIANT_NAMES = Object.keys(VARIANTS) as [VariantName, ...VariantName[]];

export const gesture = defineAction({
  name: 'gesture',
  summary: `Gesture with one or both hands: ${VARIANT_NAMES.join(', ')}. "point" can follow a target.`,
  fields: {
    variant: z.enum(VARIANT_NAMES).default('open'),
    hand: hand.optional(),
    target: id.optional(),
    durationSec: duration,
  },
  refs: { target: 'target' },
  defaultSec: 1.3,
  compile: (action, ctx) =>
    ctx.addClip({ clip: 'gesture', variant: action.variant, hand: action.hand, target: action.target }),
  clips: {
    gesture(pose, { clip, elapsed, weight, seed, held, locate, raiseBrows }) {
      const w = weight(0.22, 0.3) * clamp(clip.intensity, 0, 1.2);
      const variant: GestureVariant = VARIANTS[clip.variant as VariantName];
      const shape = variant(elapsed, Math.sin(elapsed * 7.5 + (seed % 7)) * 0.05);
      // Use the free hand when the right one is carrying something, unless the point is to raise that thing.
      const main: Hand = clip.hand ?? (held('handR') && clip.variant !== 'raise' ? 'handL' : 'handR');
      const other: Hand = main === 'handR' ? 'handL' : 'handR';
      const side = main === 'handR' ? 1 : -1;
      pose[main].local = lerp3(pose[main].local, shape.main, w);
      if (clip.variant === 'point' && clip.target) {
        pose[main].target = locate(clip.target);
        pose[main].reach = Math.max(pose[main].reach, w);
      }
      if (shape.other && !held(other)) pose[other].local = lerp3(pose[other].local, shape.other, w);
      pose.twist += (shape.twist ?? 0) * w * side;
      pose.lean += (shape.lean ?? 0) * w;
      pose.headRoll += (shape.roll ?? 0) * w;
      pose.headPitch += (shape.pitch ?? 0) * w;
      raiseBrows((shape.brow ?? 0) * w);
    },
  },
});
