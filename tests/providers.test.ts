import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { ACTIONS } from '../src/actions/index.ts';
import { direct, llmFrom } from '../src/director/director.ts';
import { systemPrompt } from '../src/director/prompt.ts';
import { loadShow } from '../src/director/shows.ts';
import { ElevenLabsProvider, wordsFromCharacters } from '../src/speech/elevenlabs.ts';
import { JobBudget, limitsFrom } from '../src/util/budget.ts';
import { raw } from './helpers.ts';

let server: Server | undefined;
afterEach(() => {
  server?.close();
  server = undefined;
});
/** Local stand-in for a hosted API. */
async function mock(reply: (body: any, n: number, headers: Record<string, unknown>, url: string) => unknown) {
  const calls: any[] = [];
  server = createServer((q, s) => {
    let b = '';
    q.on('data', (d) => (b += d));
    q.on('end', () => {
      const j = JSON.parse(b);
      calls.push(j);
      s.setHeader('content-type', 'application/json');
      s.end(JSON.stringify(reply(j, calls.length, q.headers, q.url!)));
    });
  });
  await new Promise<void>((ok) => server!.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, calls };
}

describe('spend guard', () => {
  it('blocks paid calls until authorised, then caps them', () => {
    expect(() => new JobBudget(limitsFrom({})).charge('x', true, 0.01)).toThrow(/ALLOW_PAID_PROVIDERS/);
    const b = new JobBudget(limitsFrom({ ALLOW_PAID_PROVIDERS: '1', MAX_SPEND_USD: '0.02' }));
    b.charge('x', true, 0.015);
    expect(() => b.charge('x', true, 0.015)).toThrow(/MAX_SPEND_USD/);
    expect(b.spendUsd).toBe(0.015);
    const c = new JobBudget(limitsFrom({ MAX_PROVIDER_REQUESTS: '1' }));
    c.charge('x', false, 0);
    expect(() => c.charge('x', false, 0)).toThrow(/request limit/);
    expect(() => limitsFrom({ MAX_SPEND_USD: 'lots' })).toThrow(/non-negative/);
  });
});
describe('ElevenLabs adapter (mock server)', () => {
  it('groups characters into words, leaving pauses out', () => {
    const t = 'Hi, you.';
    const w = wordsFromCharacters({
      characters: [...t],
      character_start_times_seconds: [...t].map((_, i) => i / 10),
      character_end_times_seconds: [...t].map((_, i) => (i + 1) / 10),
    });
    expect(w.map((x) => x.text)).toEqual(['Hi,', 'you.']);
    expect(w[0].end).toBeCloseTo(0.2);
  });
  it('sends the voice and decodes PCM', async () => {
    let seen: any;
    const m = await mock((b, _n, h, u) => {
      seen = { b, h, u };
      return {
        audio_base64: Buffer.alloc(24000 * 2).toString('base64'),
        alignment: {
          characters: ['H', 'i'],
          character_start_times_seconds: [0, 0.1],
          character_end_times_seconds: [0.1, 0.2],
        },
      };
    });
    const c = await new ElevenLabsProvider(
      { ELEVENLABS_API_KEY: 'k', ELEVENLABS_USD_PER_1K_CHARS: '0.3' },
      m.url,
    ).synthesize({
      text: 'Hi',
      voice: { provider: 'elevenlabs', model: 'm', voiceId: 'v1', speed: 1, pitchSemitones: 0 },
    });
    expect(seen.u).toBe('/v1/text-to-speech/v1/with-timestamps?output_format=pcm_24000');
    expect(seen.h['xi-api-key']).toBe('k');
    expect(seen.b.model_id).toBe('m');
    expect(c.samples.length).toBe(48000);
    expect(c.words).toEqual([{ text: 'Hi', start: 0, end: 0.2 }]);
  });
});
describe('director (mock server)', () => {
  const chat = (x: unknown) => ({
    choices: [{ message: { content: typeof x === 'string' ? x : JSON.stringify(x) } }],
  });
  const budget = () => new JobBudget(limitsFrom({}));
  it('returns errors to the model and accepts the corrected plan', async () => {
    const bad = raw(1);
    bad.scenes[0].beats[0].camera.target = 'steve';
    const m = await mock((_b, n) => chat(n === 1 ? bad : raw(1)));
    const e = await direct('tin', {
      show: loadShow('smoko'),
      llm: llmFrom({ LLM_BASE_URL: m.url, LLM_MODEL: 'x' }),
      budget: budget(),
    });
    expect(e.id).toBe('smoko-001');
    expect(m.calls).toHaveLength(2);
    expect(m.calls[1].messages.at(-1).content).toContain('steve');
  });
  it('tells the model about every action and the whole cast', () => {
    const show = loadShow('smoko');
    const prompt = systemPrompt(show);
    for (const name of [...ACTIONS.keys(), ...show.cast.map((c) => c.asset)]) expect(prompt).toContain(name);
  });
  it('gives up after its attempts', async () => {
    const m = await mock(() => chat('I would rather not.'));
    await expect(
      direct('tin', {
        show: loadShow('smoko'),
        llm: llmFrom({ LLM_BASE_URL: m.url, LLM_MODEL: 'x' }),
        budget: budget(),
        attempts: 2,
      }),
    ).rejects.toThrow(/after 2 attempts/);
    expect(m.calls).toHaveLength(2);
  });
  it('treats remote endpoints as paid', () => {
    expect(() => llmFrom({ LLM_BASE_URL: 'https://api.example.com/v1', LLM_MODEL: 'x' })).toThrow(
      /LLM_USD_PER_REQUEST/,
    );
    expect(
      llmFrom({ LLM_BASE_URL: 'https://api.example.com/v1', LLM_MODEL: 'x', LLM_USD_PER_REQUEST: '0.1' })
        .paid,
    ).toBe(true);
  });
});
