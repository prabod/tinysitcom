import { envelope, lerp, lerp3, smooth } from '../animation/math.ts';
import { hand, id } from '../schema/fields.ts';
import type { Vec3 } from '../schema/timeline.ts';
import { defineAction } from './define.ts';

/** Seconds from the start of the wind-up to contact. */
const CONTACT_SEC = 0.44;
const SWING_SEC = 1.05;
const DAZED_SEC = 1.5;

export const slap = defineAction({
  name: 'slap',
  summary:
    'Cartoon slap. "at" is the moment of contact, so pair it with a line\'s cutOff to interrupt someone.',
  fields: { target: id, hand: hand.default('handR') },
  refs: { target: 'actor' },
  check: (action) =>
    action.target === action.actor ? 'slap needs a different cast member as "target"' : undefined,
  compile(action, ctx) {
    const victim = ctx.stance(action.target);
    const dims = ctx.dims(action.target);
    // The hand meets the cheek on its own side, and the head snaps the other way.
    const side = action.hand === 'handL' ? -1 : 1;
    const x = side * dims.halfWidth * 0.68;
    const z = dims.halfWidth * 0.3;
    const cheek: Vec3 = [
      victim.pos[0] + Math.cos(victim.yaw) * x + Math.sin(victim.yaw) * z,
      victim.pos[1] + dims.eyeHeight - dims.faceHalfHeight * 0.35,
      victim.pos[2] - Math.sin(victim.yaw) * x + Math.cos(victim.yaw) * z,
    ];
    ctx.assertReach(action.hand, cheek);
    const start = Math.max(ctx.sceneStart, ctx.start - CONTACT_SEC);
    const contact = start + CONTACT_SEC;
    ctx.tracksOf(action.target).clips.push({
      clip: 'slapped',
      start: contact,
      end: contact + DAZED_SEC,
      intensity: action.intensity,
      sign: side === -1 ? 1 : -1,
    });
    ctx.addSound('whoosh', Math.max(0, contact - 0.2), `slap:${action.actor}`, -6);
    ctx.addSound('slap', contact, `slap:${action.target}`, 3);
    return ctx.addClip({ clip: 'slap', hand: action.hand, point: cheek }, start, start + SWING_SEC);
  },
  clips: {
    slap(pose, { clip, elapsed }) {
      const side = clip.hand ?? 'handR';
      const sign = side === 'handL' ? 1 : -1;
      const strikeStart = CONTACT_SEC - 0.1;
      const windUp = smooth(elapsed / 0.2) * (1 - smooth((elapsed - strikeStart) / 0.1));
      const strike =
        elapsed < CONTACT_SEC
          ? smooth((elapsed - strikeStart) / 0.1)
          : 1 - smooth((elapsed - CONTACT_SEC - 0.06) / 0.12);
      const follow = envelope(elapsed, CONTACT_SEC, clip.end - clip.start, 0.12, 0.35);
      const wound = lerp3(pose[side].local, [0.72, 1.2, 0.3], windUp);
      pose[side].local = lerp3(wound, [-0.62, 0.02, 0.72], follow);
      pose[side].target = [...clip.point!];
      pose[side].reach = Math.max(pose[side].reach, strike);
      pose.twist += sign * clip.intensity * (0.32 * windUp - 0.2 * Math.max(strike, follow * 0.9));
      pose.lean += clip.intensity * (0.1 * Math.max(strike, follow * 0.5) - 0.05 * windUp);
    },
    slapped(pose, { clip, elapsed }) {
      const k = clip.intensity;
      const snap = smooth(elapsed / 0.07) * (1 - smooth((elapsed - 0.75) / 0.6));
      const wobble = Math.exp(-elapsed * 6) * Math.sin(elapsed * 24);
      pose.headYaw += clip.sign * k * (0.85 * snap + 0.12 * wobble);
      pose.headRoll -= clip.sign * k * (0.2 * snap + 0.1 * wobble);
      pose.headPitch += 0.05 * snap * k;
      pose.twist += clip.sign * 0.14 * snap * k;
      pose.sway -= clip.sign * 0.07 * snap * k;
      pose.squash += 0.04 * wobble * k;
      pose.ear += 0.6 * snap;
      pose.crest += 0.8 * snap;
      pose.face.lid = lerp(pose.face.lid, 1, envelope(elapsed, -0.001, 0.3, 0.03, 0.12));
    },
  },
});
