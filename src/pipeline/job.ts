import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { encodeWav } from '../audio/wav.ts';
import { type Compiled, compileEpisode } from '../compiler/compile.ts';
import { type Episode, parseEpisode } from '../schema/episode.ts';
import { LIP_SYNC_MODES, type LipSync, SpeechService } from '../speech/service.ts';
import { JobBudget, limitsFrom } from '../util/budget.ts';

const isLipSync = (x: string): x is LipSync => (LIP_SYNC_MODES as readonly string[]).includes(x);

/** Read and validate an episode file. */
export function readEpisode(path: string): Episode {
  if (!existsSync(path)) throw new Error(`Episode file not found: ${path}`);
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    throw new Error(`${path} is not valid JSON: ${(e as Error).message}`);
  }
  return parseEpisode(json);
}
export interface Job {
  episode: Episode;
  compiled: Compiled;
  budget: JobBudget;
  outDir: string;
  compileSec: number;
}

/** Episode file -> compiled timeline, written with its alignment and per-line audio. */
export async function compileJob(o: {
  episodePath: string;
  speech?: string;
  lipSync?: string;
  outRoot?: string;
}): Promise<Job> {
  const t0 = performance.now();
  const episode = readEpisode(o.episodePath);
  const budget = new JobBudget(limitsFrom(process.env));
  const lipSync = o.lipSync ?? process.env.LIPSYNC ?? 'auto';
  if (!isLipSync(lipSync))
    throw new Error(`Unknown lip-sync mode "${lipSync}". Known: ${LIP_SYNC_MODES.join(', ')}`);
  const speech = new SpeechService({
    provider: o.speech ?? process.env.SPEECH_PROVIDER ?? 'kokoro',
    budget,
    lipSync,
  });
  const compiled = await compileEpisode(episode, speech, budget.limits);
  const outDir = join(o.outRoot ?? 'out', episode.id);
  mkdirSync(join(outDir, 'audio'), { recursive: true });
  writeFileSync(join(outDir, 'timeline.json'), JSON.stringify(compiled.timeline, null, 1));
  writeFileSync(join(outDir, 'alignment.json'), JSON.stringify(compiled.alignment, null, 1));
  for (const l of compiled.timeline.lines)
    writeFileSync(
      join(outDir, 'audio', `${l.id}-${l.speaker}.wav`),
      encodeWav(compiled.audio.get(l.audioKey)!.samples),
    );
  return { episode, compiled, budget, outDir, compileSec: (performance.now() - t0) / 1000 };
}
