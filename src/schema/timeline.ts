/** Compiled timeline: the only input the renderer needs. Times are seconds; cuts and beats sit on frame boundaries. */
import type { Emotion } from '../animation/emotions.ts';
import type { SoundId } from '../audio/sounds.ts';
import type { CameraPreset } from '../camera/presets.ts';

export type Vec3 = [number, number, number];

export const VISEMES = ['rest', 'closed', 'small', 'wide', 'ao', 'rounded', 'teeth', 'fv', 'l'] as const;
export type Viseme = (typeof VISEMES)[number];
export type Hand = 'handL' | 'handR';

export interface CameraSpec {
  preset: CameraPreset;
  target: string;
  secondary?: string;
  azimuthDeg: number;
  heightOffset: number;
  distanceScale: number;
  move?: { kind: 'dolly' | 'pan'; amount: number };
}
export interface Shot {
  beatId: string;
  sceneId: string;
  startFrame: number;
  endFrame: number;
  start: number;
  end: number;
  camera: CameraSpec;
}
export interface MouthCue {
  start: number;
  end: number;
  viseme: Viseme;
  amp: number;
}

export type RootSegment =
  | { kind: 'place'; t: number; end: number; pos: Vec3; yaw: number }
  | { kind: 'turn'; t: number; end: number; pos: Vec3; yaw0: number; yaw1: number }
  | { kind: 'walk'; t: number; end: number; from: Vec3; to: Vec3; yaw: number; stride: number };

export interface ClipInstance {
  /** Key of an animator in `src/actions`. */
  clip: string;
  start: number;
  end: number;
  intensity: number;
  variant?: string;
  hand?: Hand;
  target?: string;
  /** Direction for one-sided clips such as head_tilt. */
  sign: 1 | -1;
  /** Height added to a reach target, e.g. to meet a prop's grip above a surface. */
  lift?: number;
  /** Fixed world point to meet, e.g. a cheek. */
  point?: Vec3;
}
export interface SpokenWord {
  start: number;
  end: number;
  emphasis: boolean;
}

export interface ActorTracks {
  root: RootSegment[];
  clips: ClipInstance[];
  emotions: { t: number; emotion: Emotion; intensity: number }[];
  gaze: { t: number; target: string }[];
  mouth: MouthCue[];
  words: SpokenWord[];
  blinks: number[];
  freezes: { start: number; end: number }[];
  holds: { t: number; hand: Hand; prop: string | null }[];
}

export type PropKey =
  | { kind: 'at'; t: number; pos: Vec3; yaw: number }
  | { kind: 'arc'; t: number; end: number; from: Vec3; to: Vec3; yaw0: number; yaw1: number; lift: number }
  | { kind: 'held'; t: number; actor: string; hand: Hand };

export interface PropTrack {
  keys: PropKey[];
  states: { t: number; state: string }[];
}

export interface CompiledLine {
  id: string;
  beatId: string;
  speaker: string;
  text: string;
  start: number;
  end: number;
  words: { text: string; start: number; end: number; emphasis: boolean }[];
  audioKey: string;
}
export interface CaptionWord {
  text: string;
  start: number;
  end: number;
  emphasis: boolean;
}
export interface Caption {
  speaker: string;
  start: number;
  end: number;
  words: CaptionWord[];
}
export interface SfxEvent {
  id: SoundId;
  t: number;
  /** Set for loops. */
  end?: number;
  gainDb: number;
  /** What caused the sound, for debugging. */
  source: string;
}

export interface CaptionStyle {
  centerY: number;
  left: number;
  right: number;
  fontScale: number;
}

export interface Timeline {
  version: 1;
  episodeId: string;
  title: string;
  seed: number;
  style: string;
  fps: number;
  width: number;
  height: number;
  totalFrames: number;
  durationSec: number;
  sampleRate: number;
  totalSamples: number;
  captionStyle: CaptionStyle;
  cast: { id: string; asset: string; voice: string }[];
  scenes: { id: string; set: string; lighting: string; start: number; end: number }[];
  shots: Shot[];
  actors: Record<string, ActorTracks>;
  props: Record<string, PropTrack>;
  lines: CompiledLine[];
  captions: Caption[];
  sfx: SfxEvent[];
  fixtureSpeech: boolean;
}
