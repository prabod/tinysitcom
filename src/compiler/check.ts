import type { Timeline } from '../schema/timeline.ts';

/** Invariants every compiled timeline must satisfy. Throws with all problems at once. */
export function checkTimeline(tl: Timeline): void {
  const bad: string[] = [];
  const EPS = 1e-6;
  const walk = (v: unknown, path: string) => {
    if (typeof v === 'number' && !Number.isFinite(v)) bad.push(`${path} is not finite`);
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
  };
  walk(tl, 'timeline');
  const spans = (xs: { start: number; end: number }[], what: string, max = tl.durationSec) =>
    xs.forEach((x, i) => {
      if (!(x.end > x.start - EPS) || x.start < -EPS)
        bad.push(`${what}[${i}] has a bad interval ${x.start}-${x.end}`);
      if (x.end > max + EPS) bad.push(`${what}[${i}] ends after the episode`);
      if (i && x.start < xs[i - 1].end - EPS) bad.push(`${what}[${i}] overlaps the one before it`);
    });
  tl.shots.forEach((s, i) => {
    if (s.endFrame <= s.startFrame) bad.push(`shot ${i} is empty`);
    if (s.startFrame !== (i ? tl.shots[i - 1].endFrame : 0))
      bad.push(`shot ${i} does not follow shot ${i - 1}`);
  });
  if (tl.shots.at(-1)?.endFrame !== tl.totalFrames) bad.push('shots do not cover the episode');
  if (Math.abs(tl.totalSamples / tl.sampleRate - tl.totalFrames / tl.fps) > 1 / tl.fps)
    bad.push('audio and video lengths differ by more than a frame');
  spans(tl.lines, 'line');
  spans(tl.captions, 'caption');
  for (const l of tl.lines) {
    spans(l.words, `line ${l.id} word`, l.end + EPS);
    if (!l.words.length) bad.push(`line ${l.id} has no word timings`);
  }
  for (const [id, a] of Object.entries(tl.actors)) {
    spans(a.mouth, `${id} mouth`);
    a.root.forEach((s, i) => {
      if (s.end < s.t) bad.push(`${id} root[${i}] is reversed`);
      if (i && s.t < a.root[i - 1].end - EPS) bad.push(`${id} root[${i}] overlaps`);
    });
  }
  for (const c of tl.captions)
    if (
      !tl.lines.some(
        (l) =>
          l.speaker === c.speaker && c.start >= l.start - EPS && c.words.every((w) => w.end <= l.end + EPS),
      )
    )
      bad.push(`caption "${c.words.map((w) => w.text).join(' ')}" matches no spoken line`);
  if (bad.length) throw new Error(`Compiled timeline is invalid:\n  ${bad.slice(0, 20).join('\n  ')}`);
}
