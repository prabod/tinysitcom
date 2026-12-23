# Third-party material

The code, characters, sets, textures, sound effects and episodes in this repository are original and covered by [LICENSE](LICENSE), except for the font below.

| Item                                       | Where it comes from                                                  | Licence                                               |
| ------------------------------------------ | -------------------------------------------------------------------- | ----------------------------------------------------- |
| Lilita One (`assets/fonts/`)               | `@fontsource/lilita-one` 5.3.1                                       | OFL-1.1, text in `assets/fonts/LilitaOne-LICENSE.txt` |
| Kokoro-82M model and voices                | Downloaded by `npm run setup:voices`, pinned in `config/models.json` | Apache-2.0                                            |
| three, zod, onnxruntime-node, vite, vitest | npm                                                                  | MIT                                                   |
| playwright, typescript                     | npm                                                                  | Apache-2.0                                            |
| biome                                      | npm                                                                  | MIT or Apache-2.0                                     |
| rhubarb-lip-sync-wasm                      | npm; wraps Rhubarb Lip Sync by Daniel S. Wolf                        | MIT                                                   |
| phonemizer                                 | npm; bundles eSpeak NG                                               | Apache-2.0 wrapper, **eSpeak NG is GPL-3.0**          |
| ElevenLabs voices (optional)               | Hosted service                                                       | The terms of your ElevenLabs plan                     |

**About eSpeak NG:** this repository does not contain it; npm installs it when you run `npm ci`. If you distribute a bundle that includes `node_modules`, such as a Docker image, the GPL's terms apply to that bundle. It does not affect the videos you render.
