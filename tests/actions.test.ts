import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { type ActionContext, clipFrame, defineAction } from '../src/actions/define.ts';
import { ACTIONS, CLIP_ANIMATORS } from '../src/actions/index.ts';
import { poseAt } from '../src/animation/pose.ts';
import { emptyTracks } from '../src/compiler/scene-builder.ts';
import { CHARACTERS } from '../src/registry.ts';
import type { ClipInstance } from '../src/schema/timeline.ts';
import { compile, raw } from './helpers.ts';

const context = {
  actorId: 'a',
  seed: 1,
  dims: CHARACTERS['wombat-v1'].dims,
  locate: () => [0, 1, 4] as [number, number, number],
};
const standing = () => ({
  ...emptyTracks(),
  root: [{ kind: 'place' as const, t: 0, end: 0, pos: [0, 0, 0] as [number, number, number], yaw: 0 }],
});

describe('action definitions', () => {
  it.each([...ACTIONS.values()])('$name describes itself and only references its own fields', (action) => {
    expect(action.summary).toMatch(/\.$/);
    for (const field of Object.keys(action.refs ?? {})) expect(action.fields).toHaveProperty(field);
  });
  it('supply defaults and reject unknown fields', () => {
    const { schema } = defineAction({
      name: 'wave',
      summary: 'Wave.',
      fields: { speed: z.number().default(2) },
      compile: (_, ctx) => ctx.addClip({ clip: 'wave' }),
    });
    expect(schema.parse({ clip: 'wave', actor: 'a' })).toEqual({
      clip: 'wave',
      actor: 'a',
      at: 'beat.start',
      offsetSec: 0,
      intensity: 1,
      speed: 2,
    });
    expect(() => schema.parse({ clip: 'wave', actor: 'a', sped: 3 })).toThrow(/sped/);
  });
  it.each([...CLIP_ANIMATORS.keys()])(
    'clip %s leaves the pose alone at both ends and finite between',
    (name) => {
      const clip: ClipInstance = {
        clip: name,
        start: 1,
        end: 2,
        intensity: 1,
        sign: 1,
        variant: 'open',
        target: 'camera',
        point: [0.2, 1, 0.5],
      };
      const pose = (t: number, clips: ClipInstance[]) => poseAt({ ...standing(), clips }, t, context);
      for (const t of [0.9, 2.1]) expect(pose(t, [clip])).toEqual(pose(t, []));
      const middle = pose(1.4, [clip]);
      expect(middle).not.toEqual(pose(1.4, []));
      expect(JSON.stringify(middle)).not.toContain('null');
    },
  );
  it('clip weights rise, hold and fall', () => {
    const clip: ClipInstance = { clip: 'x', start: 0, end: 1, intensity: 1, sign: 1 };
    const rest = {
      seed: 0,
      locate: () => [0, 0, 0] as [number, number, number],
      held: () => null,
      raiseBrows() {},
    };
    const weight = (t: number) => clipFrame(clip, t, rest).weight(0.2, 0.2);
    expect([0, 0.5, 1].map(weight)).toEqual([0, 1, 0]);
  });
});

describe('slap', () => {
  const interrupted = () => {
    const episode = raw(3);
    const [first] = episode.scenes[0].beats;
    const [victim, striker] = episode.cast.map((c: { id: string }) => c.id);
    episode.scenes[0].stage.actors.forEach((a: Record<string, string>) => {
      if (a.actor === striker) Object.assign(a, { anchor: 'chat_left', face: victim });
      if (a.actor === victim) Object.assign(a, { anchor: 'chat_right', face: striker });
    });
    episode.scenes[0].beats = [
      {
        ...first,
        id: 'interrupt',
        dialogue: { speaker: victim, text: 'Hold on what?', cutOff: 'wh—' },
        actions: [{ actor: striker, clip: 'slap', target: victim, at: 'dialogue.end' }],
        holdSec: 1.5,
      },
    ];
    return { episode, striker, victim };
  };
  it('lands when the interrupted line stops', async () => {
    const { episode, striker, victim } = interrupted();
    const { timeline } = await compile(episode);
    const contact = timeline.sfx.find((s) => s.id === 'slap')!.t;
    const [line] = timeline.lines;
    expect(line.text).toBe('Hold on wh—');
    expect(contact - line.end).toBeGreaterThanOrEqual(0);
    expect(contact - line.end).toBeLessThan(0.04);
    expect(timeline.actors[victim].clips.find((c) => c.clip === 'slapped')!.start).toBeCloseTo(contact);
    expect(timeline.actors[striker].clips.find((c) => c.clip === 'slap')!.start).toBeLessThan(contact);
  });
  it('needs someone else to hit', async () => {
    const { episode, striker } = interrupted();
    episode.scenes[0].beats[0].actions[0].target = striker;
    expect(() => compile(episode)).toThrow(/different cast member/);
    episode.scenes[0].beats[0].actions[0].target = 'kettle';
    expect(() => compile(episode)).toThrow(/not in the cast/);
  });
});

/** The context is an interface, so an action can be tested without compiling an episode. */
it('actions can run against a stub context', () => {
  const tracks = emptyTracks();
  const ctx = { start: 2, tracks } as unknown as ActionContext;
  const end = ACTIONS.get('blink')!.compile({ clip: 'blink', actor: 'a' } as never, ctx);
  expect(tracks.blinks).toEqual([2]);
  expect(end).toBeCloseTo(2.17);
});
