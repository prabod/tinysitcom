/** Moves of the whole body. */
import { z } from 'zod';
import { footfalls, walkDuration, walkLength } from '../animation/locomotion.ts';
import { duration, id } from '../schema/fields.ts';
import { defineAction } from './define.ts';

export const walk = defineAction({
  name: 'walk',
  summary: 'Turn and walk to an anchor on the same level, then optionally face a target.',
  fields: { to: id, face: id.optional(), speed: z.number().min(0.4).max(2).default(1) },
  refs: { to: 'anchor', face: 'target' },
  compile(action, ctx) {
    const from = ctx.stance(action.actor).pos;
    const to = ctx.set.anchors[action.to].pos;
    const length = walkLength({ from, to });
    if (length < 0.05) ctx.fail(`already at "${action.to}"`);
    if (Math.abs(from[1] - to[1]) > 0.01)
      ctx.fail(`"${action.to}" is at a different height; walks stay on one level`);
    const yaw = Math.atan2(to[0] - from[0], to[2] - from[2]);
    const { stride, walkSpeed } = ctx.dims(action.actor);
    const go = ctx.addTurn(ctx.start, yaw);
    const step = {
      kind: 'walk' as const,
      t: go,
      end: go + walkDuration(length, walkSpeed * action.speed),
      from,
      to,
      yaw,
      stride,
    };
    const end = ctx.addMove(step);
    for (const t of footfalls(step)) ctx.addSound('step', t, `step:${action.actor}`);
    return action.face ? ctx.addTurn(end, ctx.yawTowards(to, action.face)) : end;
  },
});

export const turn = defineAction({
  name: 'turn',
  summary: 'Turn on the spot to face a target.',
  fields: { face: id, durationSec: duration },
  refs: { face: 'target' },
  compile(action, ctx) {
    const yaw = ctx.yawTowards(ctx.stance(action.actor).pos, action.face);
    return ctx.addTurn(ctx.start, yaw, action.durationSec);
  },
});

export const freeze = defineAction({
  name: 'freeze',
  summary: 'Stop the body dead while the eyes and face stay live.',
  fields: { durationSec: duration },
  defaultSec: 1,
  compile(_, ctx) {
    const end = ctx.start + ctx.length;
    ctx.tracks.freezes.push({ start: ctx.start, end });
    return end;
  },
});

export const sit = defineAction({
  name: 'sit',
  summary: 'Sit on the current anchor.',
  fields: { durationSec: duration },
  defaultSec: 3,
  compile: (_, ctx) => ctx.addClip({ clip: 'sit' }),
  clips: {
    sit(pose, { weight }) {
      const w = weight(0.4, 0.4);
      pose.hipDrop += 0.02 * w;
      pose.feetForward += 0.2 * w;
      pose.lean -= 0.05 * w;
    },
  },
});
