/** The episode format. Everything an author, or a model, writes passes through here before anything runs. */
import { z } from 'zod';
import { ActionSchema } from '../actions/index.ts';
import { EMOTIONS } from '../animation/emotions.ts';
import { SOUND_IDS } from '../audio/sounds.ts';
import { CAMERA_PRESET_NAMES } from '../camera/presets.ts';
import { CHARACTERS, SETS, STYLES } from '../registry.ts';
import { checkReferences } from './episode-references.ts';
import { hand, id, seconds, timing } from './fields.ts';

/** Registry IDs as a non-empty tuple, which `z.enum` needs. */
const idsOf = (table: Record<string, unknown>) => Object.keys(table) as [string, ...string[]];

export const CameraSchema = z.strictObject({
  preset: z.enum(CAMERA_PRESET_NAMES),
  target: id,
  secondary: id.optional(),
  azimuthDeg: z.number().min(-60).max(60).default(0),
  heightOffset: z.number().min(-0.8).max(1.5).default(0),
  distanceScale: z.number().min(0.6).max(1.8).default(1),
  move: z
    .strictObject({ kind: z.enum(['dolly', 'pan']), amount: z.number().min(-0.35).max(0.35) })
    .optional(),
});

export const DialogueSchema = z.strictObject({
  speaker: id,
  text: z
    .string()
    .trim()
    .min(1)
    .max(220)
    .regex(/[A-Za-z]/, 'needs at least one word'),
  emotion: z.enum(EMOTIONS).default('neutral'),
  intensity: z.number().min(0).max(1.3).default(1),
  /** Free-text direction for providers that accept it. Kokoro ignores it. */
  delivery: z.string().max(200).optional(),
  leadSec: seconds(4).default(0.12),
  pauseAfterSec: seconds(4).default(0.2),
  /** J-cut: the line starts this long before the picture cuts to its beat. Lines never overlap each other. */
  preLapSec: seconds(1.5).default(0),
  pauses: z
    .array(z.strictObject({ afterWord: z.string().min(1), sec: z.number().min(0.05).max(3) }))
    .max(6)
    .default([]),
  emphasis: z.array(z.string().min(1)).max(6).default([]),
  /** Chop the line partway through its last word, shown in captions as this text, e.g. "wh—". */
  cutOff: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .regex(/[A-Za-z]/)
    .optional(),
});

export const BeatSchema = z.strictObject({
  id,
  camera: CameraSchema,
  dialogue: DialogueSchema.optional(),
  actions: z.array(ActionSchema).max(20).default([]),
  props: z
    .array(z.strictObject({ prop: id, state: id, ...timing }))
    .max(10)
    .default([]),
  sfx: z
    .array(
      z.strictObject({ id: z.enum(SOUND_IDS), ...timing, gainDb: z.number().min(-30).max(6).default(0) }),
    )
    .max(10)
    .default([]),
  /** Extra time after the dialogue (or the whole length of a silent beat). */
  holdSec: seconds(6).default(0),
  /** Extend the beat until its actions finish. */
  waitForActions: z.boolean().default(false),
});
export type Beat = z.infer<typeof BeatSchema>;

const StageSchema = z.strictObject({
  actors: z
    .array(
      z.strictObject({
        actor: id,
        anchor: id,
        face: id.default('camera'),
        lookAt: id.default('camera'),
        emotion: z.enum(EMOTIONS).default('neutral'),
      }),
    )
    .min(1)
    .max(4),
  props: z
    .array(
      z.strictObject({
        prop: id,
        at: id.optional(),
        heldBy: id.optional(),
        hand: hand.default('handR'),
        state: id.optional(),
      }),
    )
    .max(20)
    .default([]),
});

const EpisodeShape = z.strictObject({
  $schema: z.string().optional(),
  schemaVersion: z.literal(1),
  id,
  title: z.string().min(1).max(100),
  seed: z
    .number()
    .int()
    .min(0)
    .max(2 ** 31),
  style: z.enum(idsOf(STYLES)),
  cast: z
    .array(z.strictObject({ id, asset: z.enum(idsOf(CHARACTERS)), voice: id }))
    .min(1)
    .max(4),
  scenes: z
    .array(
      z.strictObject({
        id,
        set: z.enum(idsOf(SETS)),
        lighting: id,
        stage: StageSchema,
        beats: z.array(BeatSchema).min(1).max(30),
      }),
    )
    .min(1)
    .max(5),
  captions: z
    .strictObject({
      centerY: z.number().min(0.55).max(0.8).default(0.735),
      left: z.number().min(0.04).max(0.2).default(0.07),
      right: z.number().min(0.08).max(0.25).default(0.13),
      fontScale: z.number().min(0.7).max(1.3).default(1),
    })
    .prefault({}),
  output: z
    .strictObject({
      width: z.literal(1080),
      height: z.literal(1920),
      fps: z.union([z.literal(24), z.literal(25), z.literal(30), z.literal(60)]),
    })
    .default({ width: 1080, height: 1920, fps: 30 }),
});
export type Episode = z.infer<typeof EpisodeShape>;

export const EpisodeSchema = EpisodeShape.superRefine((episode, ctx) => {
  checkReferences(episode, (path, message) => ctx.addIssue({ code: 'custom', path, message }));
});

/** Validate an episode. Throws one error that lists every problem and where it is. */
export function parseEpisode(json: unknown): Episode {
  const result = EpisodeSchema.safeParse(json);
  if (result.success) return result.data;
  const problems = result.error.issues.map((i) => `  ${i.path.join('.') || '(root)'}: ${i.message}`);
  throw new Error(`Episode is invalid:\n${problems.join('\n')}`);
}
export const episodeJsonSchema = () => z.toJSONSchema(EpisodeSchema, { io: 'input' });
