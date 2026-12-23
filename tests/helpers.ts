import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compileEpisode } from '../src/compiler/compile.ts';
import { parseEpisode } from '../src/schema/episode.ts';
import { SpeechService } from '../src/speech/service.ts';
import { JobBudget, limitsFrom } from '../src/util/budget.ts';

export const raw = (n: 1 | 2 | 3): any => JSON.parse(readFileSync(`episodes/cafe-0${n}.json`, 'utf8'));
export const tempDir = () => mkdtempSync(join(tmpdir(), 'tinysitcom-'));
/** Offline speech with a throwaway cache. */
export const fixtureSpeech = (dir = tempDir(), env: NodeJS.ProcessEnv = {}) => {
  const budget = new JobBudget(limitsFrom(env));
  return { budget, dir, service: new SpeechService({ provider: 'fixture', budget, cacheDir: dir, env }) };
};
export const compile = (json: unknown, speech = fixtureSpeech(), maxRenderSec = 60) =>
  compileEpisode(parseEpisode(json), speech.service, { maxRenderSec });
