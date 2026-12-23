import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { InferenceSession, Tensor } from 'onnxruntime-node';
import { resample } from '../audio/wav.ts';
import { phonemizeWords } from './phonemes.ts';
import type { PhoneTiming, SpeechClip, SpeechProvider, SynthesisRequest, WordTiming } from './types.ts';

export const KOKORO_DIR = '.cache/models/kokoro';
/** One duration unit is 600 samples at 24 kHz. */
const UNIT_SEC = 600 / 24000;
/**
 * The decoder sounds each token this many units before its nominal slot. Measured at 60-65 ms by lining up predicted
 * sibilants and vowels with band energy across all six episode lines.
 */
const DECODER_LEAD = 2.5;
const LEAD_SEC = 0.04;
const TAIL_SEC = 0.14;

/**
 * This export returns raw float durations, but its decoder rounds each token (half to even) to at least one unit.
 * Using the raw values drifts by up to 100 ms within a sentence.
 */
export const wholeUnits = (raw: number[]): number[] =>
  raw.map((d) => {
    const f = Math.floor(d);
    const r = d - f;
    return Math.max(1, r > 0.5 || (r === 0.5 && f % 2 === 1) ? f + 1 : f);
  });

/**
 * Kokoro-82M (Apache-2.0) through ONNX Runtime on CPU. This export also returns the duration predictor's
 * output, so word and phone times are the synthesiser's own alignment instead of an estimate.
 */
export class KokoroProvider implements SpeechProvider {
  readonly id = 'kokoro';
  readonly paid = false;
  #session?: Promise<InferenceSession>;
  #vocab?: Record<string, number>;

  estimateUsd() {
    return 0;
  }

  async synthesize({ text, voice }: SynthesisRequest): Promise<SpeechClip> {
    const modelPath = join(KOKORO_DIR, 'model.onnx');
    const voicePath = join(KOKORO_DIR, 'voices', `${voice.voiceId}.bin`);
    for (const p of [modelPath, voicePath])
      if (!existsSync(p)) throw new Error(`Kokoro file missing: ${p}. Run "npm run setup:voices".`);
    this.#vocab ??= JSON.parse(readFileSync(join(KOKORO_DIR, 'tokenizer.json'), 'utf8')).model
      .vocab as Record<string, number>;
    // One thread: float reductions then always happen in the same order, so audio is repeatable.
    this.#session ??= InferenceSession.create(modelPath, { intraOpNumThreads: 1, interOpNumThreads: 1 });
    const session = await this.#session;

    const words = await phonemizeWords(text);
    const tokens: { id: number; word: number; phone: string }[] = [];
    words.forEach((w, wi) => {
      for (const ch of w.phones)
        if (ch in this.#vocab!) tokens.push({ id: this.#vocab![ch], word: wi, phone: ch });
      if (w.punct) tokens.push({ id: this.#vocab![w.punct], word: -1, phone: w.punct });
      if (wi < words.length - 1) tokens.push({ id: this.#vocab![' '], word: -1, phone: ' ' });
    });
    if (!tokens.length || tokens.length > 500)
      throw new Error(`Line has ${tokens.length} phonemes; supported range is 1-500`);

    const pitch = 2 ** (voice.pitchSemitones / 12);
    const raw = readFileSync(voicePath);
    const styles = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
    const row = Math.min(tokens.length, styles.length / 256 - 1);
    const ids = BigInt64Array.from([0, ...tokens.map((t) => t.id), 0], BigInt);
    const result = await session.run({
      input_ids: new Tensor('int64', ids, [1, ids.length]),
      style: new Tensor('float32', styles.slice(row * 256, row * 256 + 256), [1, 256]),
      speed: new Tensor('float32', Float32Array.of(voice.speed / pitch), [1]),
    });
    const wave = result.waveform.data as Float32Array;
    const durations = wholeUnits(Array.from(result.durations.data as Iterable<number | bigint>, Number));
    if (durations.length !== ids.length)
      throw new Error(`Kokoro returned ${durations.length} durations for ${ids.length} tokens`);
    // Exact by construction. If a model update breaks this, timings would drift, so stop instead.
    const units = durations.reduce((a, b) => a + b, 0);
    if (units * 600 !== wave.length)
      throw new Error(`Kokoro timing mismatch: ${units} units for ${wave.length} samples`);

    // Token i of `tokens` is durations[i + 1]; resampling by `pitch` shortens everything equally.
    const k = UNIT_SEC / pitch;
    let t = Math.max(0, durations[0] - DECODER_LEAD) * k;
    const spans = tokens.map((tok, i) => {
      const start = t;
      t += durations[i + 1] * k;
      return { ...tok, start, end: t };
    });
    const spoken = spans.filter((s) => s.word >= 0);
    const from = Math.max(0, spoken[0].start - LEAD_SEC);
    const to = spoken.at(-1)!.end + TAIL_SEC;
    const all = resample(wave, 2 / pitch);
    const samples = all.slice(Math.round(from * 48000), Math.min(all.length, Math.round(to * 48000)));
    const fade = 240;
    for (let i = 0; i < fade; i++) {
      samples[i] *= i / fade;
      samples[samples.length - 1 - i] *= i / fade;
    }

    const phones: PhoneTiming[] = spans.map((s) => ({
      phone: s.phone,
      start: Math.max(0, s.start - from),
      end: s.end - from,
    }));
    const timed: WordTiming[] = words.map((w, wi) => {
      const own = spans.filter((s) => s.word === wi);
      return { text: w.text, start: Math.max(0, own[0].start - from), end: own.at(-1)!.end - from };
    });
    return { samples, words: timed, phones, timingSource: 'kokoro-duration-predictor' };
  }
}
