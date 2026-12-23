/** Small head movements. */
import { z } from 'zod';
import { duration } from '../schema/fields.ts';
import { defineAction } from './define.ts';

export const nod = defineAction({
  name: 'nod',
  summary: 'Nod yes.',
  fields: { durationSec: duration },
  defaultSec: 0.6,
  compile: (_, ctx) => ctx.addClip({ clip: 'nod' }),
  clips: {
    nod(pose, { clip, elapsed, weight }) {
      pose.headPitch += weight(0.08, 0.15) * clip.intensity * 0.16 * Math.sin(elapsed * 12);
    },
  },
});

export const shakeHead = defineAction({
  name: 'shake_head',
  summary: 'Shake the head no.',
  fields: { durationSec: duration },
  defaultSec: 0.8,
  compile: (_, ctx) => ctx.addClip({ clip: 'shake_head' }),
  clips: {
    shake_head(pose, { clip, elapsed, weight }) {
      pose.headYaw += weight(0.1, 0.15) * clip.intensity * 0.24 * Math.sin(elapsed * 13);
    },
  },
});

export const headTilt = defineAction({
  name: 'head_tilt',
  summary: 'Tilt the head to one side and hold it.',
  fields: { direction: z.enum(['left', 'right']).default('left'), durationSec: duration },
  defaultSec: 1.2,
  compile: (action, ctx) => ctx.addClip({ clip: 'head_tilt', sign: action.direction === 'left' ? -1 : 1 }),
  clips: {
    head_tilt(pose, { clip, weight }) {
      pose.headRoll += weight(0.2, 0.25) * 0.26 * clip.intensity * clip.sign;
    },
  },
});

export const leanIn = defineAction({
  name: 'lean_in',
  summary: 'Lean towards whatever is in front.',
  fields: { durationSec: duration },
  defaultSec: 1.4,
  compile: (_, ctx) => ctx.addClip({ clip: 'lean_in' }),
  clips: {
    lean_in(pose, { clip, weight }) {
      const w = weight(0.3, 0.35) * clip.intensity;
      pose.lean += 0.17 * w;
      pose.headForward += 0.07 * w;
      pose.headPitch -= 0.1 * w;
    },
  },
});
