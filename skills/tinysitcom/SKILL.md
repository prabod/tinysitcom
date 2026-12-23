---

name: tinysitcom
description: Write and render short vertical cartoons with the tinysitcom engine, which turns a JSON episode into an MP4 with voices, lip-sync, captions and sound. Use when someone wants a funny short, sketch, skit, cartoon, or animated video for TikTok, Reels or Shorts, or wants to edit an episode or add a character, action, sound or set to tinysitcom.
license: MIT
---

# tinysitcom

You write an episode as JSON. The engine does the voices, animation, camera, captions, sound and video. Your job is the comedy, the staging, and checking the result.

## 1. Get the engine

Work inside a tinysitcom checkout: a folder whose `package.json` has `"name": "tinysitcom"`. If there isn't one, tell the user what setup will download, then run:

```sh
git clone https://github.com/prabod/tinysitcom.git && cd tinysitcom
npm ci --ignore-scripts
npm run setup:browser    # Chromium
npm run setup:voices     # local voice model, about 330 MB
npm run doctor
```

It needs Node 22.18+ and ffmpeg. `doctor` says how to fix anything missing. On a machine without a graphics card, set `RENDER_GL=software`.

## 2. See what you can use

```sh
npm run catalog
```

This lists every character, voice, action, camera preset, sound, prop, and place to stand, with positions. Use only names from this list. Then read one file in `episodes/` as a model, and [references/episode-format.md](references/episode-format.md) for every field.

## 3. Write the episode

Save it as `episodes/<name>.json`, with a new `id` so it doesn't overwrite another episode's output.

**Comedy**

- One small problem, treated as a very big one. Every beat should raise the stakes or turn them.
- 15 to 25 seconds, 5 to 9 beats, 3 to 6 short lines, 25 to 40 spoken words.
- Put the joke in what people do as well as what they say. It has to work on mute.
- After the punchline, hold on a silent face for 1 to 2 seconds. That pause is often the laugh.
- Write original characters and dialogue. Don't recreate scenes from existing shows, and don't portray real people without their permission.

**Staging**

- Open on `establishing`. Use at least three camera presets, and change shot on every beat.
- Every cast member must be staged in every scene.
- Hands reach about 0.6 m. To touch a prop, stand right beside it. `table_behind` is the spot for the biscuit tin.
- Keep faces visible. Stage people with `"face": "camera"` and turn their heads with `lookAt`. Two people facing each other are seen side-on, and hair can hide a face completely.
- Keep the lines of sight simple: use `look_at` so people look at whoever is speaking, or at the thing they want.
- Time actions to words, with `"at": "word:biscuit"`, and not by guessing seconds.

## 4. Check it, then look at it

```sh
npm run validate -- --episode episodes/<name>.json --speech fixture   # fast: names, reach, framing
npm run render   -- --episode episodes/<name>.json --preset draft     # real voices, 540×960
npm run validate -- --episode episodes/<name>.json                    # full checks, including the draft
```

Fix every `FAIL`. Error messages name the beat and what would work. Common ones:

| Message                                          | Fix                                                              |
| ------------------------------------------------ | ---------------------------------------------------------------- |
| `target is 0.9 m from the shoulder`              | Move the actor to a closer anchor, or walk there first           |
| `starts at … while an earlier move runs until …` | Delay the second walk or turn with `offsetSec`                   |
| `captions clear of face`                         | Raise `distanceScale` to about 1.15, or reduce the camera `move` |
| `is not a word in this beat's dialogue`          | `at`, `pauses` and `emphasis` must match the line's words        |

Then **open `out/<id>/contact-sheet.png` and look at it**. Passing checks does not mean it is funny or clear. Check that each shot shows what matters, faces are visible, nobody blocks the action, and the punchline has room. Adjust and render again. Finished speech is cached, so changing cameras and actions is quick.

## 5. Finish

```sh
npm run render -- --episode episodes/<name>.json --preset final       # 1080×1920
```

Give the user the path, `out/<id>/final.mp4`, and say what you checked. You can't hear the audio, so ask them to listen for odd pronunciations. Spelling a word the way it sounds usually fixes one, but the caption shows that spelling too.

## Paid voices

The default voices are free and local. Use `--speech elevenlabs` only if the user asks for it. They set the key and spending limit in `.env` themselves. Never print that file or raise the limit for them.

## Adding characters, actions or sets

Follow `docs/EXTENDING.md` in the checkout. Each is one definition plus one line in a list. Afterwards run `npm run schema`, then `npm run check`.
