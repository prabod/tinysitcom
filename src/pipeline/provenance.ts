/** Fingerprints of the code and assets behind a render, so cached frames and finished files can be traced. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hashOf } from '../util/hash.ts';

/** Everything that can change a pixel. */
const ENGINE_DIRS = [
  'src/actions',
  'src/animation',
  'src/camera',
  'src/characters',
  'src/render',
  'src/scene',
  'src/sets',
  'assets/characters',
  'assets/fonts',
  'assets/sets',
];
const ENGINE_FILES = ['src/registry.ts', 'player.html', 'package-lock.json'];

export function engineHash(): { engine: string; assets: Record<string, string> } {
  const files = ENGINE_DIRS.flatMap((d) =>
    readdirSync(d, { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile() && f.name !== '.DS_Store')
      .map((f) => join(f.parentPath, f.name)),
  )
    .concat(ENGINE_FILES)
    .sort();
  const each = files.map((f) => [f, hashOf(readFileSync(f))] as const);
  return { engine: hashOf(each), assets: Object.fromEntries(each.filter(([f]) => f.startsWith('assets/'))) };
}
