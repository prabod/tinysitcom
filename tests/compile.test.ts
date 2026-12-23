import { describe, expect, it } from 'vitest';
import { checkTimeline } from '../src/compiler/check.ts';
import { applyCutOff, applyPauses } from '../src/compiler/speech-edits.ts';
import { sheetFrames } from '../src/export/sheet.ts';
import { World } from '../src/scene/world.ts';
import { compile, fixtureSpeech, raw } from './helpers.ts';

describe('timeline compiler', () => {
  it.each([1, 2, 3] as const)('episode %i has contiguous shots and matching audio length', async (n) => {
    const { timeline: tl } = await compile(raw(n));
    let f = 0;
    for (const s of tl.shots) {
      expect(s.startFrame).toBe(f);
      expect(s.endFrame).toBeGreaterThan(f);
      f = s.endFrame;
    }
    expect(f).toBe(tl.totalFrames);
    expect(Math.abs(tl.totalSamples / tl.sampleRate - tl.totalFrames / tl.fps)).toBeLessThan(1 / tl.fps);
    for (let i = 1; i < tl.lines.length; i++)
      expect(tl.lines[i].start).toBeGreaterThanOrEqual(tl.lines[i - 1].end - 1e-6);
  });
  it('is deterministic', async () => {
    expect((await compile(raw(1))).timeline).toEqual((await compile(raw(1))).timeline);
  });
  it('lets the audio set the timing', async () => {
    const e = raw(1);
    const b = e.scenes[0].beats[2];
    const a = await compile(raw(1));
    b.dialogue.text += ' And I counted them twice.';
    const z = await compile(e);
    expect(z.timeline.totalFrames).toBeGreaterThan(a.timeline.totalFrames + 20);
  });
  it('does not synthesise again when only the camera changes', async () => {
    const first = fixtureSpeech();
    const e = raw(1);
    await compile(e, first);
    expect(first.budget.requests).toBe(3);
    const second = fixtureSpeech(first.dir);
    e.scenes[0].beats[2].camera = { preset: 'closeup', target: 'wally' };
    await compile(e, second);
    expect(second.budget.requests).toBe(0);
  });
  it('captions follow the spoken words and never overlap', async () => {
    for (const n of [1, 2, 3] as const) {
      const { timeline: tl } = await compile(raw(n));
      expect(tl.captions.flatMap((c) => c.words.map((w) => w.text)).join(' ')).toBe(
        tl.lines.map((l) => l.text).join(' '),
      );
      tl.captions.forEach((c, i) => {
        expect(c.words.length).toBeLessThanOrEqual(5);
        if (i) expect(c.start).toBeGreaterThanOrEqual(tl.captions[i - 1].end - 1e-6);
      });
    }
  });
  it('only the speaker has mouth cues', async () => {
    const { timeline: tl } = await compile(raw(1));
    for (const [id, a] of Object.entries(tl.actors))
      for (const c of a.mouth)
        expect(
          tl.lines.some((l) => l.speaker === id && c.start >= l.start - 1e-6 && c.end <= l.end + 0.02),
        ).toBe(true);
  });
  it('fails clearly on impossible direction', async () => {
    let e = raw(1);
    e.scenes[0].stage.actors[0].anchor = 'mark_left';
    await expect(compile(e)).rejects.toThrow(/can reach/);
    e = raw(2);
    e.scenes[0].beats[0].actions.push({ actor: 'wally', clip: 'walk', to: 'mark_centre', offsetSec: 0.5 });
    await expect(compile(e)).rejects.toThrow(/earlier move runs until/);
    e = raw(1);
    e.scenes[0].beats[4].dialogue.preLapSec = 1.5;
    e.scenes[0].beats[4].dialogue.leadSec = 0;
    await expect(compile(e)).rejects.toThrow(/before the previous line ends/);
    await expect(compile(raw(1), fixtureSpeech(), 5)).rejects.toThrow(/MAX_RENDER_SEC/);
  });
  it('rejects a corrupted timeline', async () => {
    const { timeline } = await compile(raw(1));
    const a = structuredClone(timeline);
    a.shots[1].startFrame += 3;
    expect(() => checkTimeline(a)).toThrow(/does not follow/);
    const b = structuredClone(timeline);
    b.actors.wally.mouth[0].start = NaN;
    expect(() => checkTimeline(b)).toThrow(/not finite/);
  });
  it('inserts authored pauses without touching the speech around them', async () => {
    const { service } = fixtureSpeech();
    const base = await service.line('wally-au', 'Stop. Look here.');
    const out = applyPauses(base, [{ afterWord: 'stop', sec: 0.5 }]);
    expect(out.samples.length).toBe(base.samples.length + 24000);
    expect(out.words[0]).toEqual(base.words[0]);
    expect(out.words[1].start - base.words[1].start).toBeCloseTo(0.5, 6);
  });
  it('changes camera at cuts and keeps it inside the set', async () => {
    for (const n of [1, 2, 3] as const) {
      const { timeline: tl } = await compile(raw(n));
      const w = new World(tl);
      const { min, max } = w.setAt(0).cameraBounds;
      for (let i = 1; i < tl.shots.length; i++) {
        const a = w.camera(tl.shots[i].start - 0.01).pos;
        const b = w.camera(tl.shots[i].start + 0.001).pos;
        expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeGreaterThan(0.1);
      }
      for (let t = 0; t < tl.durationSec; t += 0.2)
        w.camera(t).pos.forEach((v, k) => {
          expect(v).toBeGreaterThanOrEqual(min[k]);
          expect(v).toBeLessThanOrEqual(max[k]);
        });
    }
  });
  it('moves the lid from tin to table and leaves the tin alone', async () => {
    const { timeline: tl } = await compile(raw(1));
    const w = new World(tl);
    const set = w.setAt(0);
    const end = tl.durationSec - 0.01;
    expect(w.prop('biscuit_tin_lid', 0).pos).toEqual(set.surfaces.tin_top.pos);
    expect(w.prop('biscuit_tin_lid', end).pos).toEqual(set.surfaces.table_left.pos);
    expect(w.prop('biscuit_tin', end).pos).toEqual(w.prop('biscuit_tin', 0).pos);
  });
  it('contact sheet covers establishing, speaking, gesture and reaction', async () => {
    for (const n of [1, 2, 3] as const) {
      const labels = sheetFrames((await compile(raw(n))).timeline)
        .map((s) => s.label)
        .join('|');
      for (const want of ['establishing', 'speaking', 'gesture', 'reaction']) expect(labels).toContain(want);
    }
  });
});

describe('interruptions', () => {
  it('cuts a line inside its last word and shows the cut text', async () => {
    const { service } = fixtureSpeech();
    const base = await service.line('wally-au', 'Hold on what?');
    const out = applyCutOff(base, 'wh—');
    const was = base.words.at(-1)!;
    const w = out.words.at(-1)!;
    expect(w.text).toBe('wh—');
    expect(w.end).toBeLessThan(was.end);
    expect(out.samples.length).toBeLessThan(base.samples.length);
    expect(out.cues.every((c) => c.end <= w.end + 1e-6)).toBe(true);
  });
});
