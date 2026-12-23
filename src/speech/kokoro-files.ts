/** The pinned Kokoro model and voice files listed in `config/models.json`. */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export interface ModelPack {
  repo: string;
  revision: string;
  dir: string;
  license: string;
  files: Record<string, { remote: string; bytes: number; sha256: string }>;
}
export const loadKokoroPack = (): ModelPack => JSON.parse(readFileSync('config/models.json', 'utf8')).kokoro;

/** Files that are absent or the wrong size. `setup:voices` also verifies checksums. */
export function missingKokoroFiles(pack = loadKokoroPack()): string[] {
  return Object.entries(pack.files)
    .filter(([name, file]) => {
      const path = join(pack.dir, name);
      return !existsSync(path) || statSync(path).size !== file.bytes;
    })
    .map(([name]) => name);
}
