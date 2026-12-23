import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { rhubarbCues } from '../alignment/rhubarb.ts';
import { phonesToCues, type RawCue, RHUBARB_MAP, tidyCues } from '../animation/visemes.ts';
import { decodeWav, encodeWav } from '../audio/wav.ts';
import { need } from '../registry.ts';
import type { JobBudget } from '../util/budget.ts';
import { hashOf } from '../util/hash.ts';
import { SPEECH_PROVIDERS } from './providers.ts';
import type { PhoneTiming, SpeechProvider, VoiceConfig, WordTiming } from './types.ts';

export const LIP_SYNC_MODES = ['auto', 'phones', 'rhubarb'] as const;
/** Where mouth shapes come from. `auto` uses the voice's own phone timings when it has them. */
export type LipSync = (typeof LIP_SYNC_MODES)[number];
export interface VoiceEntry {
  description: string;
  gainDb: number;
  /** Settings by provider name. `voiceIdEnv` reads the ID from an environment variable. */
  providers: Record<
    string,
    Omit<VoiceConfig, 'provider' | 'voiceId'> & { voiceId?: string; voiceIdEnv?: string }
  >;
}

export interface PreparedLine {
  key: string;
  samples: Float32Array;
  words: WordTiming[];
  cues: RawCue[];
  gainDb: number;
  timingSource: string;
  lipSource: string;
  cached: boolean;
  voice: VoiceConfig;
}
/** Bump when synthesis or cue code changes meaning, so stale cache entries are ignored. */
const CACHE_VERSION = 5;

export function loadVoices(path = 'assets/voices.json'): Record<string, VoiceEntry> {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export class SpeechService {
  readonly provider: string;
  readonly #voices = loadVoices();
  readonly #budget: JobBudget;
  readonly #dir: string;
  readonly #lip: LipSync;
  readonly #env: NodeJS.ProcessEnv;
  #impl?: SpeechProvider;
  constructor(o: {
    provider: string;
    budget: JobBudget;
    env?: NodeJS.ProcessEnv;
    lipSync?: LipSync;
    cacheDir?: string;
  }) {
    need(SPEECH_PROVIDERS, o.provider, 'speech provider');
    this.provider = o.provider;
    this.#budget = o.budget;
    this.#env = o.env ?? process.env;
    this.#lip = o.lipSync ?? 'auto';
    this.#dir = o.cacheDir ?? '.cache/speech';
  }
  hasVoice(id: string) {
    return Object.hasOwn(this.#voices, id);
  }

  voice(id: string): VoiceConfig {
    const v = need(this.#voices, id, 'voice');
    if (SPEECH_PROVIDERS[this.provider].anyVoice)
      return { provider: this.provider, model: 'any', voiceId: id, speed: 1, pitchSemitones: 0 };
    const p = v.providers[this.provider];
    if (!p) throw new Error(`Voice "${id}" has no ${this.provider} configuration`);
    const { voiceIdEnv, voiceId, ...rest } = p;
    const resolved = voiceId ?? (voiceIdEnv ? this.#env[voiceIdEnv] : undefined);
    if (!resolved) throw new Error(`Voice "${id}" needs ${voiceIdEnv ?? 'a voiceId'} for ${this.provider}`);
    return { provider: this.provider, ...rest, voiceId: resolved };
  }

  /** Synthesise one line, or replay it from cache. Camera and staging edits never reach this key. */
  async line(voiceId: string, text: string, delivery?: string): Promise<PreparedLine> {
    const voice = this.voice(voiceId);
    const key = hashOf({ v: CACHE_VERSION, voice, text, delivery });
    const dir = join(this.#dir, key);
    const gainDb = this.#voices[voiceId].gainDb;
    let words: WordTiming[];
    let phones: PhoneTiming[] | undefined;
    let timingSource: string;
    let samples: Float32Array;
    let cached = true;
    if (existsSync(join(dir, 'meta.json'))) {
      ({ words, phones, timingSource } = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')));
      ({ samples } = decodeWav(readFileSync(join(dir, 'audio.wav'))));
    } else {
      cached = false;
      this.#impl ??= SPEECH_PROVIDERS[this.provider].create(this.#env);
      const impl = this.#impl;
      const req = { text, voice, delivery };
      this.#budget.charge(`${impl.id} speech`, impl.paid, impl.estimateUsd(req));
      const clip = await impl.synthesize(req);
      if (!clip.samples.length || !clip.words.length)
        throw new Error(`${impl.id} returned empty speech for "${text}"`);
      ({ words, phones, timingSource } = clip);
      mkdirSync(dir, { recursive: true });
      const wav = encodeWav(clip.samples);
      writeFileSync(join(dir, 'audio.wav'), wav);
      ({ samples } = decodeWav(wav));
      const tmp = join(dir, 'meta.json.tmp');
      writeFileSync(tmp, JSON.stringify({ text, voice, words, phones, timingSource }, null, 1));
      renameSync(tmp, join(dir, 'meta.json'));
    }
    const { cues, source: lipSource } = await this.#mouthCues(dir, samples, text, phones, timingSource);
    return {
      key,
      samples,
      words,
      cues,
      gainDb,
      timingSource,
      lipSource,
      cached,
      voice,
    };
  }

  /** Mouth shapes from the voice's phone timings, or from Rhubarb listening to the audio. */
  async #mouthCues(
    dir: string,
    samples: Float32Array,
    text: string,
    phones: PhoneTiming[] | undefined,
    timingSource: string,
  ): Promise<{ cues: RawCue[]; source: string }> {
    const mode = this.#lip === 'auto' ? (phones ? 'phones' : 'rhubarb') : this.#lip;
    if (mode === 'phones') {
      if (!phones) throw new Error(`${this.provider} gives no phone timings; use --lipsync rhubarb`);
      return { cues: phonesToCues(phones), source: `${timingSource} phones` };
    }
    const file = join(dir, 'rhubarb.json');
    if (!existsSync(file)) writeFileSync(file, JSON.stringify(await rhubarbCues(samples, text)));
    const shapes: { start: number; end: number; value: string }[] = JSON.parse(readFileSync(file, 'utf8'));
    const cues = shapes.map(({ start, end, value }) => {
      const viseme = RHUBARB_MAP[value];
      if (!viseme) throw new Error(`Unmapped Rhubarb shape "${value}"`);
      return { start, end, viseme };
    });
    return { cues: tidyCues(cues), source: 'rhubarb-wasm 0.1.8' };
  }
}
