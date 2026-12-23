/** Pose data passed from the animation layer to the rigs, plus the arm positions actions share. */
import type { CharacterDims } from '../schema/assets.ts';
import type { ActorTracks, Hand, Vec3 } from '../schema/timeline.ts';
import type { FootState } from './locomotion.ts';
import { lastAt } from './math.ts';
import type { MouthShape } from './visemes.ts';

export interface HandPose {
  /** Position relative to the shoulder in arm lengths: x outward, y up, z forward. */
  local: Vec3;
  /** World-space target that overrides `local` by `reach`. */
  target: Vec3;
  reach: number;
}
export interface Face {
  browL: number;
  browR: number;
  browAngle: number;
  lid: number;
  squint: number;
  lidTilt: number;
  pupil: number;
  smile: number;
}
/** Everything a rig needs for one instant. A pure function of (tracks, t). */
export interface Pose {
  pos: Vec3;
  yaw: number;
  bob: number;
  hipDrop: number;
  lean: number;
  sway: number;
  twist: number;
  squash: number;
  headPitch: number;
  headYaw: number;
  headRoll: number;
  headForward: number;
  handL: HandPose;
  handR: HandPose;
  footL: FootState;
  footR: FootState;
  feetForward: number;
  face: Face;
  eyeYaw: number;
  eyePitch: number;
  mouth: MouthShape;
  ear: number;
  crest: number;
  tail: number;
}

export interface PoseContext {
  actorId: string;
  seed: number;
  dims: CharacterDims;
  /** World position (a fresh array) of "camera", an actor's face, a prop or an anchor. */
  locate(target: string, t: number): Vec3;
}

/** Arm hanging at the side, in the units of `HandPose.local`. */
export const REST: Vec3 = [0.3, -0.9, 0.16];
/** Arm carrying something in front of the chest. */
export const HOLD: Vec3 = [-0.18, -0.42, 0.78];

/** Prop in a hand at time t, or null. */
export function holdingAt(tracks: ActorTracks, hand: Hand, t: number): string | null {
  const holds = tracks.holds.filter((h) => h.hand === hand);
  const i = lastAt(holds, t, (h) => h.t);
  return i < 0 ? null : holds[i].prop;
}
