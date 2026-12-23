# Notes for AI agents

- **Making an episode?** Follow [skills/tinysitcom/SKILL.md](skills/tinysitcom/SKILL.md).
- **Changing the engine?** Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/EXTENDING.md](docs/EXTENDING.md) first.

## Rules

- A frame may depend only on its time and the timeline. No `Math.random()`, `Date.now()` or saved state in anything that draws.
- Prefer a new registry entry over a special case.
- Never print or commit `.env`. Never enable paid providers or raise a spending limit yourself.
- Don't recreate characters or scenes from existing shows, or add real people without their permission.

## Before you finish

Run `npm run format`, then `npm run check`. If you changed what an episode can contain, also run `npm run schema`, and update `skills/tinysitcom/references/episode-format.md`. If the change is visible, render an episode and look at `out/<id>/contact-sheet.png`.
