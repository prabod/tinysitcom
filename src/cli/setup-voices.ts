import { createHash } from 'node:crypto';
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  renameSync,
  rmSync,
  statSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { loadKokoroPack } from '../speech/kokoro-files.ts';
import { main } from './main.ts';

async function sha256(path: string): Promise<string> {
  const h = createHash('sha256');
  await pipeline(createReadStream(path), h);
  return h.digest('hex');
}

/** Fetch the pinned Kokoro files and verify each one against its recorded SHA-256. */
await main(async () => {
  const p = loadKokoroPack();
  for (const [rel, f] of Object.entries(p.files)) {
    const path = join(p.dir, rel);
    if (existsSync(path) && statSync(path).size === f.bytes && (await sha256(path)) === f.sha256) {
      console.log(`ok        ${rel}`);
      continue;
    }
    console.log(`download  ${rel} (${(f.bytes / 1e6).toFixed(1)} MB)`);
    mkdirSync(dirname(path), { recursive: true });
    const res = await fetch(`https://huggingface.co/${p.repo}/resolve/${p.revision}/${f.remote}`);
    if (!res.ok || !res.body) throw new Error(`${f.remote}: download failed with ${res.status}`);
    const tmp = `${path}.part`;
    await pipeline(Readable.fromWeb(res.body as never), createWriteStream(tmp));
    const got = await sha256(tmp);
    if (got !== f.sha256) {
      rmSync(tmp);
      throw new Error(`${rel}: checksum mismatch, file discarded`);
    }
    renameSync(tmp, path);
  }
  console.log(`\nKokoro voices ready (${p.license}).`);
});
