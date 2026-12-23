import { describe, expect, it } from 'vitest';
import { rhubarbCues } from '../src/alignment/rhubarb.ts';
import { phonesToCues } from '../src/animation/visemes.ts';
import { mixTimeline } from '../src/audio/mix.ts';
import { renderSound, SOUND_IDS } from '../src/audio/sounds.ts';
import { decodeWav, encodeWav, resample } from '../src/audio/wav.ts';
import { wholeUnits } from '../src/speech/kokoro.ts';
import { alignGroups, phonemizeWords } from '../src/speech/phonemes.ts';
import { compile, raw } from './helpers.ts';

const tone = (f: number, n: number, sr: number) =>
  Float32Array.from({ length: n }, (_, i) => 0.5 * Math.sin((2 * Math.PI * f * i) / sr));
describe('audio', () => {
  it('round-trips WAV', () => {
    const x = tone(440, 1000, 48000);
    const y = decodeWav(encodeWav(x));
    expect(y.sampleRate).toBe(48000);
    x.forEach((v, i) => expect(Math.abs(v - y.samples[i])).toBeLessThan(1e-4));
  });
  it('resamples a tone cleanly', () => {
    const y = resample(tone(1000, 2400, 24000), 2);
    const want = tone(1000, 4800, 48000);
    for (let i = 300; i < 4500; i++) expect(Math.abs(y[i] - want[i])).toBeLessThan(0.01);
  });
  it('makes every Foley sound repeatably, finite and bounded', () => {
    for (const id of SOUND_IDS) {
      const a = renderSound(id, 4, 0.5);
      expect(a).toEqual(renderSound(id, 4, 0.5));
      expect(a.length).toBeGreaterThan(1000);
      expect(a.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.5001)).toBe(true);
      expect(a.some((v) => Math.abs(v) > 0.4)).toBe(true);
    }
  });
  it('places speech at the exact sample and keeps it above the Foley', async () => {
    const { timeline: tl, audio } = await compile(raw(1));
    const m = mixTimeline(tl, audio);
    expect(m.full.length).toBe(tl.totalSamples);
    const l = tl.lines[0];
    const s = Math.round(l.start * 48000);
    expect(m.speech.subarray(0, s).every((v) => v === 0)).toBe(true);
    expect(m.speech.subarray(s, s + 9600).some((v) => v !== 0)).toBe(true);
    const rms = (x: Float32Array) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);
    const a = Math.round(l.words[1].start * 48000);
    const b = Math.round(l.words[1].end * 48000);
    expect(rms(m.speech.subarray(a, b))).toBeGreaterThan(4 * rms(m.effects.subarray(a, b)));
  });
});
describe('phonemes', () => {
  it('keeps one phone group per word, even when eSpeak merges them', async () => {
    for (const s of [
      'You ate five of them.',
      "I've blocked out an hour for deep work. No distractions.",
      'There were six biscuits in here this morning.',
    ]) {
      const w = await phonemizeWords(s);
      expect(w.map((x) => x.text).join(' ')).toBe(s);
      expect(w.every((x) => x.phones.length > 0)).toBe(true);
      phonesToCues(
        w.flatMap((x) => [...x.phones]).map((phone, i) => ({ phone, start: i * 0.1, end: i * 0.1 + 0.1 })),
      );
    }
  });
  it('splits merged groups at the word boundary', () => {
    expect(alignGroups(['fˈIv', 'ɒv', 'ðˈɛm'], ['fˈIv', 'əvðəm'])).toEqual(['fˈIv', 'əv', 'ðəm']);
  });
});
describe('kokoro timing', () => {
  it('rounds durations the way the decoder does', () => {
    expect(wholeUnits([0.2, 1.5, 2.5, 3.49, 7.51])).toEqual([1, 2, 2, 3, 8]);
  });
});
describe('rhubarb', () => {
  it('runs offline and returns ordered cues', async () => {
    const x = new Float32Array(48000);
    x.set(
      tone(180, 24000, 48000).map((v, i) => v * Math.sin((Math.PI * i) / 24000)),
      12000,
    );
    const c = await rhubarbCues(x, 'ah');
    expect(c.length).toBeGreaterThan(0);
    for (const q of c) expect(q.end).toBeGreaterThan(q.start);
  });
});
