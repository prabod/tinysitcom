import { ACTIONS } from '../actions/index.ts';
import { EMOTIONS } from '../animation/emotions.ts';
import { SOUNDS } from '../audio/sounds.ts';
import { CAMERA_PRESETS } from '../camera/presets.ts';
import { CHARACTERS, SETS, STYLES } from '../registry.ts';
import type { Spot } from '../schema/assets.ts';
import { SPEECH_PROVIDERS } from '../speech/providers.ts';
import { loadVoices } from '../speech/service.ts';

/** Print everything an episode can refer to. */
const section = (title: string, rows: [name: string, detail: string][]) => {
  const width = Math.max(...rows.map(([name]) => name.length)) + 2;
  console.log(`\n${title}`);
  for (const [name, detail] of rows) console.log(`  ${name.padEnd(width)}${detail}`.trimEnd());
};
const describe = <T>(table: Record<string, T>, detail: (entry: T) => string) =>
  Object.entries(table).map(([name, entry]): [string, string] => [name, detail(entry)]);

section(
  'Characters',
  describe(CHARACTERS, (c) => c.description),
);
section(
  'Voices',
  describe(loadVoices(), (v) => v.description),
);
section(
  'Speech providers',
  describe(SPEECH_PROVIDERS, (p) => p.summary),
);
section(
  'Actions',
  [...ACTIONS].map(([name, a]): [string, string] => [name, a.summary]),
);
section(
  'Camera presets',
  describe(CAMERA_PRESETS, (p) => p.summary),
);
section(
  'Sounds',
  describe(SOUNDS, (s) => s.description),
);
section('Emotions', [['', EMOTIONS.join(', ')]]);
section('Styles', [['', Object.keys(STYLES).join(', ')]]);
/** Places with their position in metres: x runs left to right, y is height, z comes towards the camera. */
const places = (spots: Record<string, Spot>) =>
  Object.entries(spots)
    .map(([name, { pos }]) => `${name} (${pos.join(', ')})`)
    .join('; ');

for (const set of Object.values(SETS))
  section(`Set ${set.id}: ${set.name}`, [
    ['anchors', places(set.anchors)],
    ['surfaces', places(set.surfaces)],
    [
      'props',
      describe(set.props, (p) => p.states.join('/'))
        .map(([n, s]) => `${n} (${s})`)
        .join(', '),
    ],
    ['lighting', Object.keys(set.lighting).join(', ')],
  ]);
