/** Handling props. The hand meets the prop's grip; the prop's own track carries it from there. */
import { z } from 'zod';
import { deg, envelope, lerp3 } from '../animation/math.ts';
import { duration, hand, id } from '../schema/fields.ts';
import type { Vec3 } from '../schema/timeline.ts';
import { type ActionContext, type ClipAnimator, defineAction } from './define.ts';

/** Seconds from the start of a reach until the hand meets the prop. */
const CONTACT_SEC = 0.33;
const REACH_SEC = 0.65;

/** Where a prop rests, or null while someone holds it. */
function restingAt(ctx: ActionContext, prop: string): { pos: Vec3; yaw: number } | null {
  const key = ctx.propKey(prop);
  if (key.kind === 'held') return null;
  return key.kind === 'arc' ? { pos: key.to, yaw: key.yaw1 } : { pos: key.pos, yaw: key.yaw };
}

/** The hand holding a prop. Fails if the acting character is not the one holding it. */
function holdingHand(ctx: ActionContext, actor: string, prop: string) {
  const key = ctx.propKey(prop);
  if (key.kind !== 'held' || key.actor !== actor) return ctx.fail(`${actor} is not holding "${prop}"`);
  return key.hand;
}

const reach: ClipAnimator = (pose, { clip, weight, locate }) => {
  const w = weight(0.32, 0.3);
  const side = clip.hand ?? 'handR';
  pose[side].target = locate(clip.target!);
  pose[side].target[1] += clip.lift ?? 0;
  pose[side].reach = Math.max(pose[side].reach, w);
  pose.lean += 0.13 * w * clip.intensity;
  pose.twist += (side === 'handR' ? 0.1 : -0.1) * w;
};

export const moveProp = defineAction({
  name: 'move_prop',
  summary: 'Lift a prop and set it down on another surface in one movement.',
  fields: {
    prop: id,
    to: id,
    hand: hand.default('handR'),
    durationSec: z.number().min(0.8).max(6).default(1.4),
  },
  refs: { prop: 'movableProp', to: 'surface' },
  compile(action, ctx) {
    const from = restingAt(ctx, action.prop) ?? ctx.fail(`"${action.prop}" is being held; use "place"`);
    const to = ctx.set.surfaces[action.to];
    const grip = ctx.set.props[action.prop].grip[1];
    ctx.assertReach(action.hand, from.pos, grip);
    ctx.assertReach(action.hand, to.pos, grip);
    const lift = ctx.start + 0.34;
    const land = ctx.start + ctx.length - 0.32;
    ctx.prop(action.prop).keys.push({
      kind: 'arc',
      t: lift,
      end: land,
      from: from.pos,
      to: to.pos,
      yaw0: from.yaw,
      yaw1: deg(to.yawDeg),
      lift: 0.13,
    });
    ctx.addPropSound(action.prop, 'lift', lift);
    ctx.addPropSound(action.prop, 'place', land - 0.02);
    return ctx.addClip({ clip: 'reach', hand: action.hand, target: action.prop });
  },
  clips: { reach },
});

export const grab = defineAction({
  name: 'grab',
  summary: 'Pick up a prop and keep holding it.',
  fields: { prop: id, hand: hand.default('handR') },
  refs: { prop: 'movableProp' },
  compile(action, ctx) {
    const { pos } = restingAt(ctx, action.prop) ?? ctx.fail(`"${action.prop}" is already held`);
    const grip = ctx.set.props[action.prop].grip[1];
    const contact = ctx.start + CONTACT_SEC;
    ctx.assertReach(action.hand, pos, grip);
    // Aim at the surface, not the prop: the prop leaves with the hand.
    const surface = Object.keys(ctx.set.surfaces).find((s) =>
      ctx.set.surfaces[s].pos.every((v, i) => Math.abs(v - pos[i]) < 1e-6),
    );
    ctx.prop(action.prop).keys.push({ kind: 'held', t: contact, actor: action.actor, hand: action.hand });
    ctx.tracks.holds.push({ t: contact, hand: action.hand, prop: action.prop });
    ctx.addPropSound(action.prop, 'lift', contact);
    return ctx.addClip(
      { clip: 'reach', hand: action.hand, target: surface, lift: grip },
      ctx.start,
      ctx.start + REACH_SEC,
    );
  },
});

export const place = defineAction({
  name: 'place',
  summary: 'Put a held prop down on a surface.',
  fields: { prop: id, to: id },
  refs: { prop: 'movableProp', to: 'surface' },
  compile(action, ctx) {
    const side = holdingHand(ctx, action.actor, action.prop);
    const to = ctx.set.surfaces[action.to];
    const grip = ctx.set.props[action.prop].grip[1];
    const contact = ctx.start + CONTACT_SEC;
    ctx.assertReach(side, to.pos, grip);
    ctx.prop(action.prop).keys.push({ kind: 'at', t: contact, pos: to.pos, yaw: deg(to.yawDeg) });
    ctx.tracks.holds.push({ t: contact, hand: side, prop: null });
    ctx.addPropSound(action.prop, 'place', contact);
    return ctx.addClip(
      { clip: 'reach', hand: side, target: action.to, lift: grip },
      ctx.start,
      ctx.start + REACH_SEC,
    );
  },
});

export const bite = defineAction({
  name: 'bite',
  summary: 'Take a bite of something held. The prop switches to its "bitten" state if it has one.',
  fields: { prop: id, durationSec: duration },
  refs: { prop: 'movableProp' },
  defaultSec: 1.3,
  compile(action, ctx) {
    const side = holdingHand(ctx, action.actor, action.prop);
    ctx.addSound('crunch', ctx.start + 0.34, `bite:${action.prop}`);
    if (ctx.set.props[action.prop].states.includes('bitten'))
      ctx.prop(action.prop).states.push({ t: ctx.start + 0.36, state: 'bitten' });
    return ctx.addClip({ clip: 'bite', hand: side });
  },
  clips: {
    bite(pose, { clip, elapsed, weight }) {
      const side = clip.hand ?? 'handR';
      const w = weight(0.3, 0.3);
      pose[side].local = lerp3(pose[side].local, [-0.62, 0.42, 0.72], w);
      pose.headPitch += 0.1 * w;
      const length = clip.end - clip.start;
      const chew = envelope(elapsed, 0.3, length, 0.05, 0.1) * Math.max(0, Math.sin((elapsed - 0.3) * 17));
      pose.mouth = { ...pose.mouth, open: Math.max(pose.mouth.open, chew * 0.35) };
    },
  },
});
