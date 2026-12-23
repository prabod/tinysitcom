import { z } from 'zod';
import { lerp3 } from '../animation/math.ts';
import { HOLD } from '../animation/types.ts';
import { duration } from '../schema/fields.ts';
import { defineAction } from './define.ts';

export const react = defineAction({
  name: 'react',
  summary: 'Whole-body reaction: recoil (startled hop back) or slump (deflate).',
  fields: { variant: z.enum(['recoil', 'slump']).default('recoil'), durationSec: duration },
  defaultSec: 0.8,
  compile: (action, ctx) => ctx.addClip({ clip: action.variant }),
  clips: {
    slump(pose, { clip, weight }) {
      const w = weight(0.35, 0.4) * clip.intensity;
      pose.bob -= 0.05 * w;
      pose.lean += 0.14 * w;
      pose.headPitch += 0.16 * w;
      pose.ear -= 0.7 * w;
    },
    recoil(pose, { clip, elapsed, weight, held, raiseBrows }) {
      const w = weight(0.07, 0.3) * clip.intensity;
      const settle = Math.exp(-elapsed * 7) * Math.cos(elapsed * 26);
      pose.lean -= 0.15 * w;
      pose.headPitch -= 0.07 * w;
      pose.squash += 0.07 * settle * clip.intensity;
      pose.headForward -= 0.05 * w;
      pose.ear += 0.8 * w;
      pose.crest += 0.7 * w;
      raiseBrows(0.5 * w);
      for (const hand of ['handL', 'handR'] as const)
        pose[hand].local = lerp3(pose[hand].local, held(hand) ? HOLD : [0.62, -0.42, 0.3], w * 0.8);
    },
  },
});
