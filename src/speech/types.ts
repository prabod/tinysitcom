export interface WordTiming {
  text: string;
  start: number;
  end: number;
}
export interface PhoneTiming {
  phone: string;
  start: number;
  end: number;
}

export interface VoiceConfig {
  /** Key in `src/speech/providers.ts`. */
  provider: string;
  model: string;
  voiceId: string;
  /** Speaking rate, 1 = provider default. */
  speed: number;
  /** Character pitch shift in semitones, applied by resampling (duration is compensated by `speed`). */
  pitchSemitones: number;
  settings?: Record<string, number | string | boolean>;
}

/** Audio is 48 kHz mono. All timings are seconds local to the clip. */
export interface SpeechClip {
  samples: Float32Array;
  words: WordTiming[];
  /** Phone timings when the provider exposes them (Kokoro does). */
  phones?: PhoneTiming[];
  timingSource: string;
}

export interface SynthesisRequest {
  text: string;
  voice: VoiceConfig;
  delivery?: string;
}

export interface SpeechProvider {
  readonly id: string;
  readonly paid: boolean;
  estimateUsd(req: SynthesisRequest): number;
  synthesize(req: SynthesisRequest): Promise<SpeechClip>;
}
