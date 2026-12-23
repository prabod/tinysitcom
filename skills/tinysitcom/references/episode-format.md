# Episode format

A complete, working episode. Copy it and change it.

```json
{
  "$schema": "../assets/episode.schema.json",
  "schemaVersion": 1,
  "id": "last-tea",
  "title": "The last teabag",
  "seed": 7,
  "style": "smoko-retro",
  "cast": [
    { "id": "moira", "asset": "moira-v1", "voice": "moira" },
    { "id": "gus", "asset": "gus-v1", "voice": "gus" }
  ],
  "scenes": [
    {
      "id": "kitchen",
      "set": "office-kitchen-v1",
      "lighting": "morning",
      "stage": {
        "actors": [
          {
            "actor": "moira",
            "anchor": "chat_left",
            "face": "camera",
            "lookAt": "gus",
            "emotion": "annoyed"
          },
          { "actor": "gus", "anchor": "chat_right", "face": "camera", "lookAt": "mug", "emotion": "deadpan" }
        ],
        "props": [{ "prop": "mug", "heldBy": "gus", "hand": "handR", "state": "steaming" }]
      },
      "beats": [
        {
          "id": "ask",
          "camera": {
            "preset": "establishing",
            "target": "moira",
            "move": { "kind": "dolly", "amount": 0.1 }
          },
          "dialogue": {
            "speaker": "moira",
            "text": "Is that the last teabag?",
            "emotion": "annoyed",
            "leadSec": 0.5,
            "pauseAfterSec": 0.4,
            "emphasis": ["last"]
          },
          "actions": [
            { "actor": "moira", "clip": "gesture", "variant": "point", "target": "mug", "at": "word:last" }
          ]
        },
        {
          "id": "answer",
          "camera": { "preset": "closeup", "target": "gus", "distanceScale": 1.15 },
          "dialogue": {
            "speaker": "gus",
            "text": "It was.",
            "emotion": "deadpan",
            "leadSec": 0.6,
            "pauseAfterSec": 0.6
          },
          "actions": [{ "actor": "gus", "clip": "look_at", "target": "camera", "at": "dialogue.end" }]
        },
        {
          "id": "stare",
          "camera": { "preset": "reaction", "target": "moira" },
          "holdSec": 1.6,
          "actions": [{ "actor": "moira", "clip": "expression", "emotion": "surprised", "offsetSec": 0.3 }],
          "sfx": [{ "id": "clock_tick", "offsetSec": 0.9 }]
        }
      ]
    }
  ]
}
```

IDs use lower-case letters, digits, `-` and `_`. Unknown fields are errors. `assets/episode.schema.json` is the exact definition; `npm run catalog` lists the names.

## Timing

Every action, prop change and sound takes `at` and `offsetSec`.

| `at`                             | Moment                                                         |
| -------------------------------- | -------------------------------------------------------------- |
| `beat.start` (default)           | The cut to this beat                                           |
| `beat.end`                       | The end of the beat                                            |
| `dialogue.start`, `dialogue.end` | The line starts or stops                                       |
| `word:tea`                       | That word is spoken. If it appears twice, the first one counts |

`offsetSec` shifts it by -3 to 10 seconds. Speech sets the length of a beat: `leadSec`, the line, `pauseAfterSec`, then `holdSec`. A silent beat lasts `holdSec`. `"waitForActions": true` extends a beat until its actions finish.

## Stage

- `actors[]`: `actor`, `anchor`, `face` (which way the body points), `lookAt`, `emotion`
- `props[]`: `prop`, then `at` (a surface) or `heldBy` with `hand`, and `state`

Props you leave out start in their usual place and default state. Nothing is carried from one scene to the next.

## Camera

`preset`, `target`, and optionally:

- `secondary`: the second person, needed for `two_shot`
- `azimuthDeg`: move round the subject, -60 to 60
- `distanceScale`: above 1 is further away, 0.6 to 1.8
- `heightOffset`: metres up or down
- `move`: `{ "kind": "dolly" | "pan", "amount": -0.35 to 0.35 }`. A positive dolly pushes in

`insert` targets a prop. Every other preset targets a cast member.

## Dialogue

`speaker`, `text`, `emotion`, `intensity`, and optionally:

- `leadSec`, `pauseAfterSec`: silence before and after
- `pauses`: `[{ "afterWord": "right", "sec": 0.3 }]`
- `emphasis`: words that get a bigger nod and caption
- `preLapSec`: start the line before the cut to this beat
- `cutOff`: chop the last word, shown as this text, such as `"wh—"`. Use it for interruptions
- `delivery`: a note on tone. The local voices ignore it

## Actions

All take `actor`, `at`, `offsetSec` and `intensity`. Those marked * also take `durationSec`.

| `clip`                                                    | Other fields                                    |
| --------------------------------------------------------- | ----------------------------------------------- |
| `look_at`                                                 | `target`                                        |
| `expression`                                              | `emotion`                                       |
| `walk`                                                    | `to` (an anchor), `face`, `speed`               |
| `turn` *                                                  | `face`                                          |
| `gesture` *                                               | `variant`, `hand`, `target` (for `point`)       |
| `react` *                                                 | `variant`: `recoil` or `slump`                  |
| `head_tilt` *                                             | `direction`                                     |
| `nod` *, `shake_head` *, `lean_in` *, `sit` *, `freeze` * |                                                 |
| `blink`                                                   |                                                 |
| `grab`                                                    | `prop`, `hand`                                  |
| `place`                                                   | `prop`, `to` (a surface)                        |
| `move_prop` *                                             | `prop`, `to`, `hand`                            |
| `bite` *                                                  | `prop`, which must be held                      |
| `slap`                                                    | `target`, `hand`. `at` is the moment of contact |
