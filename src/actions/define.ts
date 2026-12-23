/**
 * An action is one thing an episode can ask a character to do. Everything about it lives in one definition:
 * the fields an author may write, how it is placed on the timeline, and how it moves the body.
 * See docs/EXTENDING.md for a worked example.
 */
import { z } from 'zod';
import { envelope } from '../animation/math.ts';
import type { Pose } from '../animation/types.ts';
import type { SoundId } from '../audio/sounds.ts';
import type { CharacterDims, SetAsset } from '../schema/assets.ts';
import { id, timing } from '../schema/fields.ts';
import type {
  ActorTracks,
  ClipInstance,
  Hand,
  PropKey,
  PropTrack,
  RootSegment,
  Vec3,
} from '../schema/timeline.ts';

/** What a string field refers to, so a typo is rejected before anything renders. */
export type RefKind = 'target' | 'actor' | 'anchor' | 'surface' | 'movableProp';

/** Fields every action accepts. */
const common = { actor: id, ...timing, intensity: z.number().min(0).max(1.5).default(1) };

export type ActionSchemaOf<Name extends string, Fields extends z.ZodRawShape> = z.ZodObject<
  { clip: z.ZodLiteral<Name> } & typeof common & Fields,
  z.core.$strict
>;
type ActionOf<Name extends string, Fields extends z.ZodRawShape> = z.output<ActionSchemaOf<Name, Fields>>;

export interface Stance {
  pos: Vec3;
  yaw: number;
}

/** What `compile` can read and change. Times are episode seconds. */
export interface ActionContext {
  /** When the action starts. */
  readonly start: number;
  /** `durationSec` if the author gave one, otherwise the action's default. */
  readonly length: number;
  readonly sceneStart: number;
  readonly set: SetAsset;
  /** Tracks of the acting character. */
  readonly tracks: ActorTracks;
  tracksOf(actor: string): ActorTracks;
  dims(actor: string): CharacterDims;
  /** Where a character will be once every move so far has finished. */
  stance(actor: string): Stance;
  /** Yaw that faces a target from a position. */
  yawTowards(from: Vec3, target: string): number;
  /** Add a body clip to the acting character. Runs from `start` for `length` unless told otherwise. Returns its end. */
  addClip(clip: ClipSpec, from?: number, to?: number): number;
  /** Add a move of the whole body. Throws if it overlaps an earlier one. Returns its end. */
  addMove(segment: RootSegment): number;
  /** Turn on the spot. Returns the end time, or `from` if already facing that way. */
  addTurn(from: number, yaw: number, seconds?: number): number;
  addSound(sound: SoundId, t: number, source: string, gainDb?: number): void;
  prop(id: string): PropTrack;
  /** Latest placement of a prop. */
  propKey(id: string): PropKey;
  /** Play a prop's own lift or place sound, if it has one. */
  addPropSound(id: string, which: 'lift' | 'place', t: number): void;
  /** Throw unless the acting character can touch a point. */
  assertReach(hand: Hand, point: Vec3, gripHeight?: number): void;
  /** Stop with a message that names the beat and the action. */
  fail(message: string): never;
}
export type ClipSpec = Pick<ClipInstance, 'clip'> & Partial<Omit<ClipInstance, 'start' | 'end'>>;

/** What a clip animator can read. */
export interface ClipFrame {
  clip: ClipInstance;
  /** Seconds since the clip began. Stops while the body is frozen. */
  elapsed: number;
  /** 0 → 1 → 0 across the clip, with the given attack and release in seconds. */
  weight(attack: number, release: number): number;
  seed: number;
  locate(target: string): Vec3;
  /** Prop in a hand right now, or null. */
  held(hand: Hand): string | null;
  /** Raise both eyebrows on top of the current emotion. */
  raiseBrows(amount: number): void;
}
/** Adds one clip's movement to a pose. Must depend only on its arguments, so frames can render in any order. */
export type ClipAnimator = (pose: Pose, frame: ClipFrame) => void;

export interface ActionInput<Name extends string, Fields extends z.ZodRawShape> {
  name: Name;
  /** One line for `npm run catalog` and the director prompt. */
  summary: string;
  fields: Fields;
  refs?: { [K in keyof Fields]?: RefKind };
  /** Length in seconds when the author gives no `durationSec`. */
  defaultSec?: number;
  /** Extra check that `refs` cannot express. Return a message to reject the action. */
  check?(action: ActionOf<Name, Fields>): string | undefined;
  /** Put the action on the timeline and return when it ends. */
  compile(action: ActionOf<Name, Fields>, ctx: ActionContext): number;
  /** Animators for the clips `compile` adds, by clip name. */
  clips?: Record<string, ClipAnimator>;
}
export interface ActionDefinition<Name extends string, Fields extends z.ZodRawShape>
  extends ActionInput<Name, Fields> {
  schema: ActionSchemaOf<Name, Fields>;
}

export function defineAction<const Name extends string, Fields extends z.ZodRawShape>(
  input: ActionInput<Name, Fields>,
): ActionDefinition<Name, Fields> {
  const schema = z.strictObject({ clip: z.literal(input.name), ...common, ...input.fields });
  return { ...input, schema: schema as unknown as ActionSchemaOf<Name, Fields> };
}

export function clipFrame(
  clip: ClipInstance,
  bodyTime: number,
  rest: Omit<ClipFrame, 'clip' | 'elapsed' | 'weight'>,
): ClipFrame {
  return {
    ...rest,
    clip,
    elapsed: bodyTime - clip.start,
    weight: (attack, release) => envelope(bodyTime, clip.start, clip.end, attack, release),
  };
}
