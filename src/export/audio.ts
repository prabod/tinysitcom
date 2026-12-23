import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Mix } from '../audio/mix.ts';
import { encodeWav } from '../audio/wav.ts';
import { run } from './ffmpeg.ts';

export interface Loudness {
  integratedLufs: number;
  truePeakDb: number;
}
export const TARGET_LUFS = -16,
  MAX_TRUE_PEAK = -1;

export async function measureLoudness(path: string): Promise<Loudness> {
  const { stderr } = await run('ffmpeg', [
    '-hide_banner',
    '-nostats',
    '-i',
    path,
    '-map',
    '0:a:0',
    '-af',
    'ebur128=peak=true',
    '-f',
    'null',
    '-',
  ]);
  const tail = stderr.slice(stderr.lastIndexOf('Summary:'));
  const i = /I:\s+(-?[\d.]+|-inf) LUFS/.exec(tail);
  const p = /Peak:\s+(-?[\d.]+|-inf) dBFS/.exec(tail);
  if (!i || !p) throw new Error('Could not read loudness from ffmpeg');
  return {
    integratedLufs: Number(i[1].replace('-inf', '-99')),
    truePeakDb: Number(p[1].replace('-inf', '-99')),
  };
}

/** Linear gain to the loudness target, then a look-ahead limiter (4x oversampled) for the few peaks above the ceiling. */
export async function masterAudio(
  mix: Mix,
  dir: string,
): Promise<{ path: string; before: Loudness; after: Loudness; gainDb: number }> {
  const raw = join(dir, 'mix-raw.wav');
  const out = join(dir, 'mix.wav');
  let peak = 0;
  for (const x of mix.full) peak = Math.max(peak, Math.abs(x));
  if (!(peak > 0.001)) throw new Error('Audio mix is silent');
  // Headroom first, so writing 16-bit samples cannot clip.
  const head = Math.min(1, 0.9 / peak);
  writeFileSync(raw, encodeWav(mix.full.map((x) => x * head)));
  writeFileSync(join(dir, 'speech.wav'), encodeWav(mix.speech.map((x) => x * head)));
  writeFileSync(join(dir, 'effects.wav'), encodeWav(mix.effects.map((x) => x * head)));
  const before = await measureLoudness(raw);
  let gainDb = TARGET_LUFS - before.integratedLufs;
  let after = before;
  for (let pass = 0; pass < 3; pass++) {
    await run('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-i',
      raw,
      '-af',
      `volume=${gainDb.toFixed(3)}dB,aresample=192000,alimiter=limit=${(10 ** (-1.8 / 20)).toFixed(4)}:attack=4:release=60:level=false,aresample=48000`,
      '-c:a',
      'pcm_s16le',
      out,
    ]);
    after = await measureLoudness(out);
    if (Math.abs(after.integratedLufs - TARGET_LUFS) <= 0.3) break;
    gainDb += TARGET_LUFS - after.integratedLufs;
  }
  return { path: out, before, after, gainDb };
}
