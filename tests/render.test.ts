import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mixTimeline } from '../src/audio/mix.ts';
import { masterAudio } from '../src/export/audio.ts';
import { encode } from '../src/export/ffmpeg.ts';
import { checkMedia } from '../src/export/media.ts';
import { engineHash } from '../src/pipeline/provenance.ts';
import { type GlBackend, RenderHost } from '../src/render/browser.ts';
import { smokeTimeline } from '../src/render/smoke-timeline.ts';
import { compile, raw, tempDir } from './helpers.ts';

const W = 540;
const H = 960;
let host: RenderHost;
beforeAll(async () => {
  host = await RenderHost.open((process.env.RENDER_GL ?? 'gpu') as GlBackend);
});
afterAll(() => host?.close());

describe('renderer', () => {
  it('draws the same pixels in any order, and different ones over time', async () => {
    const tl = smokeTimeline();
    const f = [10, 40, 60, 70, 85];
    const a = await host.hashes(tl, W, H, f);
    const b = await host.hashes(tl, W, H, [...f].reverse());
    expect(b.reverse()).toEqual(a);
    expect(new Set(a).size).toBe(f.length);
  });
  it('builds identical characters for both episodes', async () => {
    const prints: unknown[] = [];
    for (const n of [1, 2] as const) {
      await (await host.page((await compile(raw(n))).timeline, W, H)).close();
      prints.push(structuredClone(host.fingerprints));
    }
    expect(prints[0]).toEqual(prints[1]);
    expect(raw(1).cast).toEqual(raw(2).cast);
    expect(Object.keys(engineHash().assets)).toContain('assets/characters/wombat-v1.json');
  });
  it('holds the mug in the paw while walking', async () => {
    const [a, b] = await host.inspect(smokeTimeline(), W, H, [5, 40]);
    const d = (f: typeof a) =>
      Math.hypot(f.props.mug[0] - f.actors.wally.pose.pos[0], f.props.mug[2] - f.actors.wally.pose.pos[2]);
    expect(Math.hypot(a.props.mug[0] - b.props.mug[0], a.props.mug[2] - b.props.mug[2])).toBeGreaterThan(0.5);
    expect(d(a)).toBeGreaterThan(0.2);
    expect(d(b)).toBeLessThan(0.8);
  });
  it('refuses frames outside the episode', async () => {
    await expect(host.hashes(smokeTimeline(), W, H, [90])).rejects.toThrow(/outside 0-89/);
  });
  it('produces a playable file from fixture speech', { timeout: 150_000 }, async () => {
    // Small frames: this checks the finished file, and CI draws without a graphics card.
    const [width, height] = [W / 2, H / 2];
    const e = raw(1);
    e.scenes[0].beats = e.scenes[0].beats.slice(2, 3);
    const { timeline: tl, audio } = await compile(e);
    const dir = tempDir();
    const m = await masterAudio(mixTimeline(tl, audio), dir);
    const out = join(dir, 'x.mp4');
    await host.capture(
      tl,
      width,
      height,
      join(dir, 'f'),
      Array.from({ length: tl.totalFrames }, (_, i) => i),
      { workers: 3, deadline: Date.now() + 120_000 },
    );
    await encode({
      framesDir: join(dir, 'f'),
      fps: tl.fps,
      frames: tl.totalFrames,
      audio: m.path,
      out,
      draft: true,
    });
    expect((await checkMedia(out, tl, { width, height })).filter((c) => !c.ok)).toEqual([]);
  });
  it('stops at the job time limit', async () => {
    await expect(
      host.capture(smokeTimeline(), W, H, tempDir(), [1, 2], { workers: 1, deadline: Date.now() - 1 }),
    ).rejects.toThrow(/time limit/);
  });
});
