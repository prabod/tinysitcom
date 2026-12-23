import { resample } from '../audio/wav.ts';
import type { SpeechClip, SpeechProvider, SynthesisRequest, WordTiming } from './types.ts';

interface Alignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

/** Group character timings into words. */
export function wordsFromCharacters(a: Alignment): WordTiming[] {
  const out: WordTiming[] = [];
  let cur: WordTiming | null = null;
  a.characters.forEach((ch, i) => {
    if (/\s/.test(ch)) {
      cur = null;
      return;
    }
    if (!cur) {
      cur = { text: '', start: a.character_start_times_seconds[i], end: 0 };
      out.push(cur);
    }
    cur.text += ch;
    // Trailing punctuation carries the pause, so it does not extend the word.
    if (!/[.,!?;:…]/.test(ch) || cur.end === 0) cur.end = a.character_end_times_seconds[i];
  });
  return out;
}

/** Hosted TTS with character timestamps. Paid: only reachable when the operator has enabled spend. */
export class ElevenLabsProvider implements SpeechProvider {
  readonly id = 'elevenlabs';
  readonly paid = true;
  readonly #key: string;
  readonly #usdPer1k: number;
  readonly #base: string;
  constructor(env: NodeJS.ProcessEnv, base = 'https://api.elevenlabs.io') {
    if (!env.ELEVENLABS_API_KEY) throw new Error('ELEVENLABS_API_KEY is not set');
    this.#usdPer1k = Number(env.ELEVENLABS_USD_PER_1K_CHARS);
    if (!(this.#usdPer1k > 0))
      throw new Error('Set ELEVENLABS_USD_PER_1K_CHARS from your plan so spend can be limited');
    this.#key = env.ELEVENLABS_API_KEY;
    this.#base = base;
  }
  estimateUsd({ text }: SynthesisRequest) {
    return (text.length / 1000) * this.#usdPer1k;
  }
  async synthesize({ text, voice }: SynthesisRequest): Promise<SpeechClip> {
    const res = await fetch(
      `${this.#base}/v1/text-to-speech/${encodeURIComponent(voice.voiceId)}/with-timestamps?output_format=pcm_24000`,
      {
        method: 'POST',
        headers: { 'xi-api-key': this.#key, 'content-type': 'application/json' },
        signal: AbortSignal.timeout(60_000),
        body: JSON.stringify({
          text,
          model_id: voice.model,
          voice_settings: { ...voice.settings, speed: voice.speed },
        }),
      },
    );
    if (!res.ok) throw new Error(`ElevenLabs returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const body = (await res.json()) as { audio_base64: string; alignment: Alignment | null };
    if (!body.alignment) throw new Error('ElevenLabs returned no alignment for this line');
    const pcm = Buffer.from(body.audio_base64, 'base64');
    const x = new Float32Array(pcm.length >> 1);
    for (let i = 0; i < x.length; i++) x[i] = pcm.readInt16LE(i * 2) / 32768;
    const pitch = 2 ** (voice.pitchSemitones / 12);
    const words = wordsFromCharacters(body.alignment).map((w) => ({
      ...w,
      start: w.start / pitch,
      end: w.end / pitch,
    }));
    return { samples: resample(x, 2 / pitch), words, timingSource: 'elevenlabs-characters' };
  }
}
