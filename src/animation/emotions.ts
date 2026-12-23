/** Facial expressions. Add one here and it becomes available to every episode and character. */
import type { Face } from './types.ts';

export interface EmotionPreset extends Face {
  headPitch: number;
  headRoll: number;
  ear: number;
  crest: number;
  lean: number;
}

const PRESETS = {
  neutral: {
    browL: 0,
    browR: 0,
    browAngle: 0,
    lid: 0.16,
    squint: 0,
    lidTilt: 0,
    pupil: 1,
    smile: 0.12,
    headPitch: 0,
    headRoll: 0,
    ear: 0,
    crest: 0.15,
    lean: 0,
  },
  annoyed: {
    browL: -0.55,
    browR: -0.55,
    browAngle: 0.42,
    lid: 0.42,
    squint: 0.35,
    lidTilt: 0.26,
    pupil: 0.92,
    smile: -0.7,
    headPitch: 0.06,
    headRoll: 0,
    ear: -0.5,
    crest: 0.5,
    lean: 0.05,
  },
  smug: {
    browL: 0.75,
    browR: -0.15,
    browAngle: 0.06,
    lid: 0.54,
    squint: 0.35,
    lidTilt: 0,
    pupil: 1,
    smile: 0.95,
    headPitch: -0.09,
    headRoll: 0.09,
    ear: 0.2,
    crest: 0.3,
    lean: -0.05,
  },
  surprised: {
    browL: 1,
    browR: 1,
    browAngle: -0.2,
    lid: -0.15,
    squint: -0.3,
    lidTilt: 0,
    pupil: 0.72,
    smile: -0.2,
    headPitch: -0.05,
    headRoll: 0,
    ear: 0.9,
    crest: 1,
    lean: -0.05,
  },
  confused: {
    browL: 0.8,
    browR: -0.4,
    browAngle: 0.1,
    lid: 0.18,
    squint: 0.15,
    lidTilt: 0,
    pupil: 0.95,
    smile: -0.35,
    headPitch: 0.02,
    headRoll: 0.17,
    ear: 0.3,
    crest: 0.6,
    lean: 0.02,
  },
  deadpan: {
    browL: -0.12,
    browR: -0.12,
    browAngle: 0,
    lid: 0.62,
    squint: 0.12,
    lidTilt: 0,
    pupil: 1,
    smile: -0.12,
    headPitch: 0,
    headRoll: 0,
    ear: -0.15,
    crest: 0,
    lean: 0,
  },
} satisfies Record<string, EmotionPreset>;

export type Emotion = keyof typeof PRESETS;
export const EMOTION_PRESETS: Record<Emotion, EmotionPreset> = PRESETS;
export const EMOTIONS = Object.keys(PRESETS) as [Emotion, ...Emotion[]];
