# Contributing

Bug reports, new characters, sets, actions and episodes are all welcome.

## Setting up

Follow the quick start in the [README](README.md), then run `npm run check`. It lints, type-checks and runs every test. The tests need Chromium and ffmpeg, but no voices, network or API keys. On a machine without a graphics card, set `RENDER_GL=software`.

## Before opening a pull request

- Run `npm run format`, then `npm run check`.
- If you changed what an episode can contain, run `npm run schema` and commit the result.
- If the change is visible, render an episode, run `npm run validate` on it, and include a still or a contact sheet.
- Add a test for new behaviour. Assets and actions are checked automatically once registered.

## Conventions

- A frame may depend only on its time and the timeline. See [the one rule](docs/ARCHITECTURE.md#one-rule-a-frame-depends-only-on-its-time).
- Prefer a new entry in a registry over a special case in the engine.
- Error messages should say what is wrong, where, and what would work.
- Runtime dependencies are few on purpose. Please open an issue before adding one.

## Content

- Contribute only work you made or have the right to share. Do not copy characters, scenes or dialogue from existing shows.
- Do not add characters based on real people without their permission.
- Do not commit API keys, generated speech or rendered videos. `.gitignore` covers the usual places.
