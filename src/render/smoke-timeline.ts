import { emptyTracks } from '../compiler/scene-builder.ts';
import { SETS } from '../registry.ts';
import type { Timeline } from '../schema/timeline.ts';

/**
 * Hand-built three-second timeline that needs no speech: a walk, a turn, expressions and every mouth shape.
 * `doctor` uses it to prove that rendering works, and the renderer tests use it as a fixture.
 */
export function smokeTimeline(): Timeline {
  const fps = 30;
  const totalFrames = 90;
  const k = SETS['office-kitchen-v1'];
  const a = k.anchors;
  const s = k.surfaces;
  const wally = emptyTracks();
  const pip = emptyTracks();
  const from = a.door.pos;
  const to = a.mark_left.pos;
  const yaw = Math.atan2(to[0] - from[0], to[2] - from[2]);
  wally.root = [
    { kind: 'place', t: 0, end: 0, pos: from, yaw },
    { kind: 'walk', t: 0.1, end: 1.5, from, to, yaw, stride: 0.62 },
    { kind: 'turn', t: 1.5, end: 1.9, pos: to, yaw0: yaw, yaw1: 0 },
  ];
  wally.gaze = [
    { t: 0, target: 'camera' },
    { t: 2.5, target: 'pip' },
  ];
  wally.emotions = [
    { t: 0, emotion: 'smug', intensity: 1 },
    { t: 2.4, emotion: 'annoyed', intensity: 1 },
  ];
  wally.mouth = (['closed', 'wide', 'teeth', 'rounded', 'ao', 'small', 'l', 'fv'] as const).map(
    (viseme, i) => ({ start: 1.9 + i * 0.12, end: 2.02 + i * 0.12, viseme, amp: 1 }),
  );
  wally.blinks = [1.2];
  wally.holds = [{ t: 0, hand: 'handR', prop: 'mug' }];
  pip.root = [{ kind: 'place', t: 0, end: 0, pos: a.fridge_top.pos, yaw: 0.1 }];
  pip.emotions = [{ t: 0, emotion: 'deadpan', intensity: 1 }];
  pip.gaze = [{ t: 0, target: 'wally' }];
  const at = (id: string) => [{ kind: 'at' as const, t: 0, pos: s[id].pos, yaw: 0 }];
  const shot = (beatId: string, f0: number, f1: number, camera: Partial<Timeline['shots'][0]['camera']>) => ({
    beatId,
    sceneId: 'k',
    startFrame: f0,
    endFrame: f1,
    start: f0 / fps,
    end: f1 / fps,
    camera: {
      preset: 'establishing' as const,
      target: 'wally',
      azimuthDeg: 0,
      heightOffset: 0,
      distanceScale: 1,
      ...camera,
    },
  });
  return {
    version: 1,
    episodeId: 'smoke',
    title: 'Smoke test',
    seed: 7,
    style: 'smoko-retro',
    fps,
    width: 1080,
    height: 1920,
    totalFrames,
    durationSec: 3,
    sampleRate: 48000,
    totalSamples: 144000,
    captionStyle: { centerY: 0.7, left: 0.07, right: 0.13, fontScale: 1 },
    cast: [
      { id: 'wally', asset: 'wombat-v1', voice: 'wally-au' },
      { id: 'pip', asset: 'cockatoo-v1', voice: 'pip-au' },
    ],
    scenes: [{ id: 'k', set: k.id, lighting: 'morning', start: 0, end: 3 }],
    shots: [shot('walk', 0, 54, {}), shot('talk', 54, 90, { preset: 'closeup' })],
    actors: { wally, pip },
    props: {
      biscuit_tin: { keys: at('table_centre'), states: [] },
      biscuit_tin_lid: { keys: at('tin_top'), states: [] },
      mug: { keys: [{ kind: 'held', t: 0, actor: 'wally', hand: 'handR' }], states: [] },
      biscuit: { keys: at('offstage'), states: [] },
      kettle: { keys: at('counter_kettle'), states: [{ t: 0, state: 'boiling' }] },
      door: { keys: [], states: [{ t: 0, state: 'open' }] },
    },
    lines: [],
    captions: [
      {
        speaker: 'wally',
        start: 1.9,
        end: 2.9,
        words: ['Every', 'mouth', 'shape'].map((text, i) => ({
          text,
          start: 1.9 + i * 0.3,
          end: 2.2 + i * 0.3,
          emphasis: i === 1,
        })),
      },
    ],
    sfx: [],
    fixtureSpeech: true,
  };
}
