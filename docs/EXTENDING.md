# Extending the engine

Every kind of thing follows the same pattern: write one definition, then add it to one list. `npm run catalog` shows what is registered, and `npm test` checks new entries automatically.

| To add          | Write                                                      | List it in                                      |
| --------------- | ---------------------------------------------------------- | ----------------------------------------------- |
| Action          | `src/actions/<name>.ts`                                    | `src/actions/index.ts`                          |
| Gesture         | An entry in `VARIANTS`                                     | `src/actions/gesture.ts`                        |
| Emotion         | An entry in `PRESETS`                                      | `src/animation/emotions.ts`                     |
| Camera shot     | An entry in `PRESETS`                                      | `src/camera/presets.ts`                         |
| Sound           | An entry in `DEFINITIONS`                                  | `src/audio/sounds.ts`                           |
| Person          | `assets/characters/<name>-v1.json`                         | `src/registry.ts`                               |
| Other creature  | The JSON, and a builder in `src/characters/`               | `src/registry.ts` and `src/characters/index.ts` |
| Set             | `assets/sets/<name>-v1.json`, and a builder in `src/sets/` | `src/registry.ts` and `src/sets/index.ts`       |
| Voice           | An entry in `assets/voices.json`                           |                                                 |
| Speech provider | A `SpeechProvider` class                                   | `src/speech/providers.ts`                       |
| Show            | `assets/shows/<name>.json`                                 |                                                 |

After changing anything an episode can refer to, run `npm run schema` to update the editor schema. A test fails if you forget.

## An action

This is a complete action. Save it as `src/actions/wave.ts`:

```ts
import { lerp3 } from '../animation/math.ts';
import { duration } from '../schema/fields.ts';
import { defineAction } from './define.ts';

export const wave = defineAction({
  name: 'wave',
  summary: 'Wave hello with the right hand.',
  // Fields an author can write, besides actor, at, offsetSec and intensity.
  fields: { durationSec: duration },
  defaultSec: 1.2,
  // Put it on the timeline and return when it ends.
  compile: (_, ctx) => ctx.addClip({ clip: 'wave' }),
  // Move the body. This runs once per frame while the clip is active.
  clips: {
    wave(pose, { elapsed, weight }) {
      const raised = weight(0.2, 0.25);
      const swing = Math.sin(elapsed * 14) * 0.16;
      pose.handR.local = lerp3(pose.handR.local, [0.55 + swing, 0.75, 0.35], raised);
      pose.headRoll += 0.08 * raised;
    },
  },
});
```

Then import it in `src/actions/index.ts` and add `wave` to `DEFINITIONS`. Episodes can now use `{ "actor": "pip", "clip": "wave" }`. Validation, the editor schema, the catalog and the director prompt pick it up without further changes.

Some details:

- **Add to the pose, don't replace it.** Several clips can be active at once, along with speech and breathing. Use `+=`, or blend with a weight.
- **`weight(attack, release)`** rises from 0 to 1 and falls back, so movements start and end smoothly.
- **References.** If a field names something, declare what kind: `refs: { target: 'actor' }`. Typos are then caught before rendering.
- **Props, sounds and other actors.** `compile` receives an `ActionContext` with helpers for them. `src/actions/slap.ts` and `src/actions/props.ts` use most of it.

## A person

Copy `assets/characters/teddy-v1.json`, then change the ID, the colours and the `look`. The options are listed in `HumanLookSchema` in `src/schema/assets.ts`. Import the file in `src/registry.ts` and add it to `CHARACTERS`.

New hairstyles go in `src/characters/human/hair.ts`, and new tops in `clothes.ts` beside it. Add the name to `HumanLookSchema` first; the type checker then points to what is missing.

## A creature that isn't a person

Write a function that takes a `CharacterAsset` and returns a `CharacterRig`. You supply the shapes for the torso, head, arms, legs, eyes and mouth, and the rig moves them. `src/characters/cockatoo.ts` is the shortest example. `dims` in the JSON file must match the model, because framing, reach and walking all use it.

## A set

The JSON file describes the set to the engine:

- **anchors**: places to stand
- **surfaces**: places to put things down
- **props**: what can be used, its states and its sounds
- **cameraBounds**: the box the camera must stay inside
- **lighting**: named presets

The builder draws it. Return a `SetInstance` with an object for each movable or stateful prop. Leave the +z side open for the camera.

## A speech provider

Implement `SpeechProvider` from `src/speech/types.ts`. Return 48 kHz mono samples and word timings. Phone timings are optional; without them, Rhubarb works out mouth shapes from the audio. Set `paid: true` for anything that costs money, and make `estimateUsd` return an upper bound, so the spending limit holds.
