/** Instructions for the director model, built from the registries so they never go stale. */
import { ACTIONS } from '../actions/index.ts';
import { EMOTIONS } from '../animation/emotions.ts';
import { CAMERA_PRESETS } from '../camera/presets.ts';
import { need, SETS } from '../registry.ts';
import type { Show } from '../schema/assets.ts';
import { episodeJsonSchema } from '../schema/episode.ts';

export function systemPrompt(show: Show): string {
  const set = need(SETS, show.set, 'set');
  const facts = {
    style: show.style,
    cast: show.cast,
    set: set.id,
    anchors: Object.fromEntries(Object.entries(set.anchors).map(([id, a]) => [id, { pos: a.pos }])),
    surfaces: Object.keys(set.surfaces),
    lighting: Object.keys(set.lighting),
    props: Object.fromEntries(
      Object.entries(set.props).map(([id, p]) => [
        id,
        { states: p.states, movable: p.movable, home: p.home },
      ]),
    ),
    actions: Object.fromEntries([...ACTIONS].map(([name, a]) => [name, a.summary])),
    cameraPresets: Object.fromEntries(Object.entries(CAMERA_PRESETS).map(([name, p]) => [name, p.summary])),
    emotions: EMOTIONS,
  };
  return [
    `You direct "${show.id}". ${show.premise} You write one episode plan as JSON. A deterministic 3D engine performs it; you never describe pixels, code or absolute times.`,
    'Aim for 15 to 25 seconds: 5 to 9 beats, 3 to 5 short lines, about 25 to 40 spoken words in total. Open with an establishing shot, use at least three camera presets, and hold a silent reaction beat after the punchline. The joke must work muted with captions. Write original dialogue and characters; do not imitate existing shows.',
    'Timing is relative: "at" is beat.start, beat.end, dialogue.start, dialogue.end or word:<a word in this beat\'s line>. Every cast member must be staged in every scene. Walks stay on one level. Insert shots target a prop; all others target a cast member. two_shot also needs "secondary".',
    show.guidance.join(' '),
    `Available assets:\n${JSON.stringify(facts)}`,
    `JSON Schema:\n${JSON.stringify(episodeJsonSchema())}`,
    'Reply with the JSON object only.',
  ].join('\n\n');
}
