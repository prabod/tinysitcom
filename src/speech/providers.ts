/** Speech engines, by the name used in `SPEECH_PROVIDER`, `--speech` and `assets/voices.json`. */
import { ElevenLabsProvider } from './elevenlabs.ts';
import { FixtureProvider } from './fixture.ts';
import { KokoroProvider } from './kokoro.ts';
import { missingKokoroFiles } from './kokoro-files.ts';
import type { SpeechProvider } from './types.ts';

export interface ProviderEntry {
  summary: string;
  create(env: NodeJS.ProcessEnv): SpeechProvider;
  /** Whether this machine is set up for it. Must not make paid requests. */
  status(env: NodeJS.ProcessEnv): { ok: boolean; detail: string };
  /** Works with any voice name, so `voices.json` needs no entry for it. */
  anyVoice?: boolean;
}

export const SPEECH_PROVIDERS: Record<string, ProviderEntry> = {
  kokoro: {
    summary: 'Local and free.',
    create: () => new KokoroProvider(),
    status() {
      const missing = missingKokoroFiles();
      return {
        ok: !missing.length,
        detail: missing.length
          ? `files missing: ${missing.join(', ')}. Run "npm run setup:voices"`
          : 'local, free',
      };
    },
  },
  elevenlabs: {
    summary: 'Hosted and paid.',
    create: (env) => new ElevenLabsProvider(env),
    status: (env) => ({
      ok: !!env.ELEVENLABS_API_KEY && env.ALLOW_PAID_PROVIDERS === '1',
      detail: 'paid; needs ELEVENLABS_API_KEY and ALLOW_PAID_PROVIDERS=1',
    }),
  },
  fixture: {
    summary: 'Tone bursts with known timings, for tests only.',
    create: () => new FixtureProvider(),
    status: () => ({ ok: true, detail: 'tests only' }),
    anyVoice: true,
  },
};
