import { writeFileSync } from 'node:fs';
import { episodeJsonSchema } from '../schema/episode.ts';

writeFileSync('assets/episode.schema.json', `${JSON.stringify(episodeJsonSchema(), null, 2)}\n`);
console.log('wrote assets/episode.schema.json');
