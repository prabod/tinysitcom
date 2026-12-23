import { seedFrom } from '../util/rng.ts';
import type { PhoneTiming, SpeechClip, SpeechProvider, SynthesisRequest, WordTiming } from './types.ts';

const LETTER: Record<string, string> = {
  a: 'ɑ',
  e: 'ɛ',
  i: 'ɪ',
  o: 'ɔ',
  u: 'u',
  y: 'i',
  c: 'k',
  q: 'k',
  x: 's',
  r: 'ɹ',
  g: 'ɡ',
  j: 'ʤ',
};

/** Offline stand-in for tests: tone bursts with timings known by construction. Never used for a deliverable. */
export class FixtureProvider implements SpeechProvider {
  readonly id = 'fixture';
  readonly paid = false;
  estimateUsd() {
    return 0;
  }
  async synthesize({ text, voice }: SynthesisRequest): Promise<SpeechClip> {
    const words: WordTiming[] = [];
    const phones: PhoneTiming[] = [];
    let t = 0.05;
    for (const w of text.split(/\s+/)) {
      const start = t;
      for (const ch of w.toLowerCase().replace(/[^a-z]/g, '')) {
        phones.push({ phone: LETTER[ch] ?? ch, start: t, end: t + 0.07 });
        t += 0.07;
      }
      words.push({ text: w, start, end: t });
      const gap = /[.!?]$/.test(w) ? 0.3 : 0.05;
      phones.push({ phone: ' ', start: t, end: t + gap });
      t += gap;
    }
    const samples = new Float32Array(Math.round((t + 0.05) * 48000));
    const f = 150 + (seedFrom(0, voice.voiceId) % 120);
    for (const p of phones)
      if (p.phone !== ' ')
        for (let i = Math.round(p.start * 48000); i < Math.round(p.end * 48000); i++)
          samples[i] = 0.3 * Math.sin((2 * Math.PI * f * i) / 48000);
    return { samples, words, phones, timingSource: 'fixture' };
  }
}
