/** Shapes of the JSON files in `assets/`. The test suite parses every registered asset with these. */
import { z } from 'zod';

const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const colour = z.string().regex(/^#[0-9a-f]{6}$/, 'use a lower-case #rrggbb colour');
const box = z.strictObject({ min: vec3, max: vec3 });

/** Measurements in metres, used for camera framing, reach and walking. */
const DimsSchema = z.strictObject({
  height: z.number().positive(),
  eyeHeight: z.number().positive(),
  faceHalfHeight: z.number().positive(),
  halfWidth: z.number().positive(),
  /** Sideways distance from the centre line to each leg. */
  hip: z.number().positive(),
  shoulderHeight: z.number().positive(),
  armLength: z.number().positive(),
  stride: z.number().positive(),
  /** Metres per second. */
  walkSpeed: z.number().positive(),
});
export type CharacterDims = z.infer<typeof DimsSchema>;

/** Options read by the `human` builder. */
const HumanLookSchema = z.strictObject({
  hair: z.enum(['crop', 'quiff', 'sweep', 'wavy', 'bob']),
  beard: z.enum(['none', 'moustache', 'short', 'trimmed', 'full']),
  top: z.enum(['overshirt', 'quarterzip', 'crew']),
  watch: z.boolean(),
  /** Body width multiplier. */
  build: z.number().positive(),
  torso: z.number().positive(),
  hipHeight: z.number().positive(),
  /** Jaw width relative to the temples. */
  jaw: z.number().positive(),
  /** Ear size multiplier. */
  ears: z.number().positive(),
  /** Eyebrow thickness. */
  brow: z.number().positive(),
  /** Eyebrow offset; positive is higher. */
  browY: z.number().default(0),
  /** Nose width multiplier. */
  nose: z.number().positive().default(1),
  /** Draw lips in `palette.lip`. */
  lips: z.boolean().default(false),
  /** Extra neck length. */
  neck: z.number().min(0).default(0),
});
export type HumanLook = z.input<typeof HumanLookSchema>;

export const CharacterAssetSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  species: z.string(),
  description: z.string(),
  /** Key in `src/characters/index.ts`. */
  builder: z.string(),
  /** Highlight colour for this character's captions. */
  captionColor: colour,
  dims: DimsSchema,
  palette: z.record(z.string(), colour),
  look: HumanLookSchema.optional(),
});
export type CharacterAsset = z.input<typeof CharacterAssetSchema>;

/** A place to stand (anchor) or to put something down (surface). */
const SpotSchema = z.strictObject({ pos: vec3, yawDeg: z.number() });
export type Spot = z.infer<typeof SpotSchema>;

const PropAssetSchema = z.strictObject({
  /** Surface the prop starts on. Movable props need one. */
  home: z.string().optional(),
  /** Position of a prop that is part of the set. */
  fixed: vec3.optional(),
  /** Where a hand takes hold, relative to the prop's base. */
  grip: vec3,
  /** Where eyes and cameras look, relative to the prop's base. */
  focus: vec3,
  /** Offset from the holding hand, in the holder's facing frame. */
  hold: vec3.optional(),
  size: z.number().positive(),
  movable: z.boolean(),
  /** The first state is the default. */
  states: z.array(z.string()).min(1),
  sounds: z
    .strictObject({
      lift: z.string().optional(),
      place: z.string().optional(),
      /** One-shot played when a state begins. */
      states: z.record(z.string(), z.string()).optional(),
      /** Sound that runs for as long as a state lasts. */
      loops: z.record(z.string(), z.string()).optional(),
    })
    .optional(),
});
export type PropAsset = z.infer<typeof PropAssetSchema>;

const LightingSchema = z.strictObject({
  sky: colour,
  ground: colour,
  ambient: z.number().min(0),
  sun: colour,
  sunIntensity: z.number().min(0),
  sunPos: vec3,
  fill: colour,
  fillIntensity: z.number().min(0),
  window: colour,
});
export type Lighting = z.infer<typeof LightingSchema>;

export const SetAssetSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  /** Key in `src/sets/index.ts`. */
  builder: z.string(),
  bounds: box,
  /** The camera is kept inside this box. */
  cameraBounds: box,
  anchors: z.record(z.string(), SpotSchema),
  surfaces: z.record(z.string(), SpotSchema),
  props: z.record(z.string(), PropAssetSchema),
  lighting: z.record(z.string(), LightingSchema),
});
export type SetAsset = z.infer<typeof SetAssetSchema>;

/** What the director model is told about a series. */
export const ShowSchema = z.strictObject({
  id: z.string(),
  premise: z.string(),
  cast: z.array(z.strictObject({ id: z.string(), asset: z.string(), voice: z.string(), role: z.string() })),
  set: z.string(),
  style: z.string(),
  guidance: z.array(z.string()),
});
export type Show = z.infer<typeof ShowSchema>;
