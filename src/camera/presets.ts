/**
 * Camera shots. Each preset says what to look at and how much to fit in frame; `World` works out the distance,
 * applies the author's adjustments and keeps the camera inside the set.
 */
import { deg, lerp3 } from '../animation/math.ts';
import type { CharacterDims } from '../schema/assets.ts';
import type { CameraSpec, Vec3 } from '../schema/timeline.ts';

export interface Framing {
  look: Vec3;
  /** Metres of the scene that fit in the height of the frame. */
  span: number;
  /** Metres that must fit across the frame. Widens the shot when `span` alone would crop the subject. */
  width?: number;
  /** Camera height above the look point, relative to its distance. */
  rise: number;
  /** Vertical field of view in degrees. */
  fov: number;
  /** Lens shift: how far above centre the look point sits, as a fraction of frame height. */
  shiftY: number;
}
export interface FramingContext {
  spec: CameraSpec;
  /** Frame width divided by height. */
  aspect: number;
  dims(actor: string): CharacterDims;
  /** Floor position. */
  feet(actor: string): Vec3;
  face(actor: string): Vec3;
  /** World position of a prop's focus point. */
  focus(prop: string): Vec3;
  propSize(prop: string): number;
}
export interface CameraPresetDefinition {
  summary: string;
  subject: 'actor' | 'prop';
  /** The shot needs a second cast member. */
  needsSecondary?: boolean;
  frame(ctx: FramingContext): Framing;
}

/** Point above an actor's feet. */
const above = (ctx: FramingContext, height: number): Vec3 => {
  const feet = ctx.feet(ctx.spec.target);
  return [feet[0], feet[1] + height, feet[2]];
};

const PRESETS = {
  establishing: {
    summary: 'Wide shot of the subject and the room.',
    subject: 'actor',
    frame(ctx) {
      const { height, halfWidth } = ctx.dims(ctx.spec.target);
      return {
        look: above(ctx, height * 0.62),
        span: height * 2.05,
        width: halfWidth * 4,
        rise: 0.2,
        fov: 34,
        shiftY: 0,
      };
    },
  },
  two_shot: {
    summary: 'Two characters together.',
    subject: 'actor',
    needsSecondary: true,
    frame(ctx) {
      const [a, b] = [ctx.spec.target, ctx.spec.secondary!];
      const [da, db] = [ctx.dims(a), ctx.dims(b)];
      const [fa, fb] = [ctx.feet(a), ctx.feet(b)];
      const look = lerp3([fa[0], ctx.face(a)[1], fa[2]], [fb[0], ctx.face(b)[1], fb[2]], 0.42);
      // Width of the pair as seen from the camera's side.
      const azimuth = deg(ctx.spec.azimuthDeg);
      const apart = Math.abs((fb[0] - fa[0]) * Math.cos(azimuth) - (fb[2] - fa[2]) * Math.sin(azimuth));
      const across = apart + da.halfWidth + db.halfWidth;
      return {
        look,
        span: da.height * 1.45,
        width: across * 1.08,
        rise: 0.1,
        fov: 28,
        shiftY: 0.07,
      };
    },
  },
  medium: {
    summary: 'Waist up.',
    subject: 'actor',
    frame(ctx) {
      const { height, eyeHeight, halfWidth } = ctx.dims(ctx.spec.target);
      return {
        look: above(ctx, eyeHeight * 0.93),
        span: height * 1.32,
        width: halfWidth * 2.7,
        rise: 0.12,
        fov: 30,
        shiftY: 0.15,
      };
    },
  },
  closeup: {
    summary: 'Head and shoulders.',
    subject: 'actor',
    frame(ctx) {
      const { eyeHeight, faceHalfHeight, halfWidth } = ctx.dims(ctx.spec.target);
      const look = above(ctx, eyeHeight * 0.98);
      return {
        look,
        span: faceHalfHeight * 3.95,
        width: halfWidth * 2.35,
        rise: 0.04,
        fov: 26,
        shiftY: 0.165,
      };
    },
  },
  reverse: {
    summary: 'Low angle, looking up at the subject.',
    subject: 'actor',
    frame(ctx) {
      const { height, eyeHeight, halfWidth } = ctx.dims(ctx.spec.target);
      return {
        look: above(ctx, eyeHeight * 0.95),
        span: height * 1.12,
        width: halfWidth * 2.6,
        rise: -0.12,
        fov: 30,
        shiftY: 0.14,
      };
    },
  },
  reaction: {
    summary: 'Tight on a silent face.',
    subject: 'actor',
    frame(ctx) {
      const { eyeHeight, faceHalfHeight, halfWidth } = ctx.dims(ctx.spec.target);
      const look = above(ctx, eyeHeight * 0.99);
      return { look, span: faceHalfHeight * 3.6, width: halfWidth * 2.2, rise: 0.02, fov: 24, shiftY: 0.11 };
    },
  },
  insert: {
    summary: 'Close shot of a prop.',
    subject: 'prop',
    frame: (ctx) => ({
      look: ctx.focus(ctx.spec.target),
      span: Math.max(0.5, ctx.propSize(ctx.spec.target) * 2.4),
      rise: 0.8,
      fov: 30,
      shiftY: 0,
    }),
  },
} satisfies Record<string, CameraPresetDefinition>;

export type CameraPreset = keyof typeof PRESETS;
export const CAMERA_PRESETS: Record<CameraPreset, CameraPresetDefinition> = PRESETS;
export const CAMERA_PRESET_NAMES = Object.keys(PRESETS) as [CameraPreset, ...CameraPreset[]];
