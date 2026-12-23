import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Show, ShowSchema } from '../schema/assets.ts';

const DIR = 'assets/shows';

/** Load a series description by ID. */
export function loadShow(id: string): Show {
  const path = join(DIR, `${id}.json`);
  if (!/^[a-z0-9-]+$/.test(id) || !existsSync(path)) {
    const known = readdirSync(DIR).filter((f) => f.endsWith('.json'));
    throw new Error(`Unknown show "${id}". Known: ${known.map((f) => f.slice(0, -5)).join(', ')}`);
  }
  return ShowSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
}
