# Architecture

An episode goes through five steps. Each one has a plain-data result, so you can inspect or test it on its own.

```
episode.json ──▶ validate ──▶ speech ──▶ compile ──▶ timeline.json ──▶ draw frames ──▶ encode ──▶ final.mp4
                 schema/      speech/    compiler/                    render/         export/
```

1. **Validate** (`src/schema`). Zod checks the shape. `episode-references.ts` then checks that every name refers to something real.
2. **Speech** (`src/speech`). Each line is synthesised, or replayed from `.cache/speech`. The result is audio, word timings and mouth shapes.
3. **Compile** (`src/compiler`). Speech and beats become a `Timeline`: exact times for every shot, move, mouth shape, caption and sound. `SceneBuilder` lets each action add its own part.
4. **Draw** (`src/render`). Headless Chromium draws each frame. `Stage` asks `poseAt` where every joint is and `World` where the camera is.
5. **Finish** (`src/export`). Audio is mixed and levelled, video is encoded, and the file is measured.

`src/pipeline` joins the steps, and `src/cli` is a thin layer over it.

## One rule: a frame depends only on its time

`poseAt(tracks, t)`, `World.camera(t)` and `SetInstance.update(t, …)` are pure functions. Nothing remembers the previous frame. That is what lets frames render in parallel and in any order, resume after a crash, and match exactly between runs.

Code that affects a frame must not use `Math.random()`, `Date.now()` or values saved from an earlier call. Use `hashNoise(seed, index)` for variation. `npm run validate` draws frames forwards and shuffled, and fails if any differ.

## Where things live

| Folder            | Contents                                                         |
| ----------------- | ---------------------------------------------------------------- |
| `src/actions`     | Everything a character can be told to do                         |
| `src/animation`   | Emotions, walking, mouth shapes, and `poseAt`, which layers them |
| `src/audio`       | Synthesised sounds and the mix                                   |
| `src/camera`      | Shot presets                                                     |
| `src/characters`  | Code that builds character models, and the shared rig            |
| `src/sets`        | Code that builds sets and their props                            |
| `src/scene`       | Geometry helpers, and `World`: where things are at a given time  |
| `src/director`    | Optional episode writing with a language model                   |
| `src/validation`  | Automatic checks on a finished episode                           |
| `src/registry.ts` | Characters and sets by ID                                        |
| `assets`          | Data: characters, sets, voices, shows and the font               |

## Coordinates

Distances are metres, y is up, and the open side of a set faces +z, towards the camera. A yaw of 0 faces the camera. A character's left hand, `handL`, is on +x. Hand positions in poses are relative to the shoulder, in arm lengths, so a gesture fits any character.

## Safety

- Episodes are data. Nothing in one is executed, and unknown fields are rejected.
- Paid requests go through `JobBudget`, which is charged before each call and refuses to pass the limit.
- API keys are read by Node only. The page that draws frames receives a timeline and nothing else.
- Model files are pinned by revision and SHA-256.
