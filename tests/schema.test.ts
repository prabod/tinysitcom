import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { episodeJsonSchema, parseEpisode } from '../src/schema/episode.ts';
import { SpeechService } from '../src/speech/service.ts';
import { JobBudget, limitsFrom } from '../src/util/budget.ts';
import { compile, raw } from './helpers.ts';

const broken = (f: (e: any) => void) => {
  const e = raw(1);
  f(e);
  return () => parseEpisode(e);
};
const beat = (e: any, id: string) => e.scenes[0].beats.find((b: any) => b.id === id);

describe('episode schema', () => {
  it('accepts the shipped episodes', () => {
    expect(parseEpisode(raw(1)).id).toBe('smoko-001');
    expect(parseEpisode(raw(2)).id).toBe('smoko-002');
    expect(parseEpisode(raw(3)).id).toBe('smoko-003');
  });
  it.each([
    ['negative hold', (e: any) => (beat(e, 'open').holdSec = -1), /holdSec/],
    ['huge hold', (e: any) => (beat(e, 'open').holdSec = 1e6), /holdSec/],
    ['non-finite number', (e: any) => (beat(e, 'open').holdSec = NaN), /holdSec/],
    ['duplicate beat', (e: any) => (beat(e, 'empty').id = 'open'), /duplicate beat id "open"/],
    ['duplicate cast', (e: any) => (e.cast[1].id = 'wally'), /duplicate cast id/],
    ['unknown character', (e: any) => (e.cast[0].asset = 'cat-v1'), /cast\.0\.asset/],
    ['unknown set', (e: any) => (e.scenes[0].set = 'moon'), /set/],
    ['unknown style', (e: any) => (e.style = 'photoreal'), /style/],
    ['unknown prop', (e: any) => (beat(e, 'open').actions[0].prop = 'laser'), /laser/],
    ['unknown target', (e: any) => (beat(e, 'open').actions[1].target = 'ghost'), /unknown target "ghost"/],
    ['bad prop state', (e: any) => (e.scenes[0].stage.props[0].state = 'melted'), /no state "melted"/],
    ['moving a fixed prop', (e: any) => (beat(e, 'open').actions[0].prop = 'fridge'), /not a movable prop/],
    ['bad time reference', (e: any) => (beat(e, 'open').actions[0].at = 'later'), /beat\.start/],
    [
      'dialogue time without dialogue',
      (e: any) => (beat(e, 'open').actions[0].at = 'dialogue.start'),
      /needs dialogue/,
    ],
    ['word not spoken', (e: any) => (beat(e, 'accusation').actions[1].at = 'word:pancake'), /pancake/],
    ['two-shot without partner', (e: any) => delete beat(e, 'sixth').camera.secondary, /secondary/],
    ['too many beats', (e: any) => (e.scenes[0].beats = Array(500).fill(beat(e, 'open'))), /beats/],
    ['oversized output', (e: any) => (e.output.width = 20000), /width/],
    ['unknown field', (e: any) => (e.script = 'rm -rf /'), /script/],
    ['unstaged cast', (e: any) => e.scenes[0].stage.actors.pop(), /not staged/],
  ])('rejects %s', (_, change, message) => {
    expect(broken(change)).toThrow(message);
  });
  it('rejects unknown providers and voices', async () => {
    expect(() => new SpeechService({ provider: 'megaphone', budget: new JobBudget(limitsFrom({})) })).toThrow(
      /Unknown speech provider/,
    );
    const e = raw(1);
    e.cast[0].voice = 'nobody';
    await expect(compile(e)).rejects.toThrow(/Unknown voice "nobody"/);
  });
  it('ships an up-to-date JSON Schema', () => {
    expect(JSON.parse(readFileSync('assets/episode.schema.json', 'utf8'))).toEqual(
      JSON.parse(JSON.stringify(episodeJsonSchema())),
    );
  });
});
