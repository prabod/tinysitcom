<div align="center">

# tinysitcom

**Sitcoms as code. Write JSON, get a cartoon.**

[![CI](https://github.com/prabod/tinysitcom/actions/workflows/ci.yml/badge.svg)](https://github.com/prabod/tinysitcom/actions/workflows/ci.yml)
[![MIT licence](https://img.shields.io/badge/licence-MIT-ffc64a)](LICENSE)

![An episode's JSON on the left and the cartoon it makes on the right. Each instruction lights up as it happens.](docs/images/demo.gif)

<sub>Part of episode 1, <a href="episodes/cafe-01.json">The emergency meeting</a>. The JSON is shortened to fit.</sub>

</div>

tinysitcom turns a JSON file into a finished vertical short, with voices, lip-sync, captions, sound effects and camera work.

- **No AI video.** Every frame is drawn from code with [Three.js](https://threejs.org), so characters never change between shots.
- **Same file, same cartoon.** Render it again and you get the same frames. Change one line and only that changes.
- **Free and local.** Voices run on your own machine. No account or API key needed.
- **No timestamps.** You say "point at the tin on the word _six_". The speech sets the pace.
- **Made for AI agents too.** Install the skill, ask for a sketch, and get an MP4.

## Make one with an AI agent

```sh
npx skills add prabod/tinysitcom
```

Then ask your agent something like:

> Make a tinysitcom episode where Gus replaces the office coffee with decaf and tells no one.

The [skill](skills/tinysitcom/SKILL.md) teaches it to install the engine, write the episode, check the staging, look at the result and fix what's wrong.

## Make one yourself

You need Node 22.18 or newer, and ffmpeg with libx264.

```sh
git clone https://github.com/prabod/tinysitcom.git && cd tinysitcom
npm ci --ignore-scripts
npm run setup:browser   # Chromium, used to draw the frames
npm run setup:voices    # voice model, about 330 MB, checked against pinned checksums
npm run doctor          # confirms everything works

npm run render -- --episode episodes/cafe-01.json --preset draft
```

Your cartoon is at `out/smoko-001/draft.mp4`.

An episode is a cast, a set and a list of beats. Each beat is one shot, with an optional line and some actions:

```json
{
  "id": "accusation",
  "camera": { "preset": "medium", "target": "wally" },
  "dialogue": {
    "speaker": "wally",
    "text": "There were six biscuits in here this morning.",
    "emotion": "annoyed"
  },
  "actions": [
    { "actor": "wally", "clip": "gesture", "variant": "point", "target": "biscuit_tin", "at": "word:six" }
  ]
}
```

Copy one from [`episodes/`](episodes) to start. The [format guide](skills/tinysitcom/references/episode-format.md) covers every field, and editors that support JSON Schema will autocomplete it. Mistakes, such as an unknown prop or a mug that's out of reach, are caught before anything renders.

## Meet the cast

![The cast in the office kitchen](docs/images/cast.png)

|           |                                                          |
| --------- | -------------------------------------------------------- |
| **Wally** | A wombat who takes break-room politics far too seriously |
| **Pip**   | A cockatoo who has seen it all before                    |
| **Moira** | Runs facilities as if the office were a cruise ship      |
| **Teddy** | On probation for eleven years, still trying to impress   |
| **Gus**   | Works in accounts. Says very little, quietly             |

## Commands

| Command                                             | What it does                                                |
| --------------------------------------------------- | ----------------------------------------------------------- |
| `npm run catalog`                                   | List every character, action, camera preset, sound and prop |
| `npm run preview -- --episode <file>`               | Play and scrub an episode in the browser                    |
| `npm run render -- --episode <file> --preset draft` | 540×960, for checking                                       |
| `npm run render -- --episode <file> --preset final` | 1080×1920, for posting                                      |
| `npm run validate -- --episode <file>`              | Check framing, captions, lip-sync, reach and rendered files |
| `npm run generate -- --idea "..." --out <file>`     | Draft an episode with a language model of your choice       |
| `npm run check`                                     | Lint, type-check and test                                   |

`render` and `validate` also take `--speech kokoro|elevenlabs`, `--lipsync auto|phones|rhubarb`, `--gl gpu|software` and `--out <dir>`.

## Add your own

New characters, actions, camera shots, sounds and voices are each one definition, plus at most one line in a list. [Extending the engine](docs/EXTENDING.md) shows each kind, starting with a complete action in about 20 lines. [Architecture](docs/ARCHITECTURE.md) explains how it all fits together.

If you base a character on a real person, ask them first.

## Better voices

The default voices are [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M): free, local and good. For [ElevenLabs](https://elevenlabs.io) voices, copy `.env.example` to `.env` and fill in your key, a voice ID for each speaker, your plan's rate, `ALLOW_PAID_PROVIDERS=1` and `MAX_SPEND_USD`. A job stops before any request that would pass your limit, and finished lines are cached, so you only pay for what changes.

## Good to know

- There is one set so far, an office kitchen. [Build another](docs/EXTENDING.md#a-set)!
- Wally and Pip are Australian at heart, but the free voices sound British.
- Frames match exactly on one machine. Different graphics cards can differ slightly.
- `generate` has only been tested against a mock server, and the Dockerfile hasn't been built yet.

## Contributing

New characters, sets and terrible office situations are very welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

[MIT licensed](LICENSE). [THIRD_PARTY.md](THIRD_PARTY.md) covers everything it builds on.
