import type { Check } from '../export/media.ts';
import type { Rect } from '../render/captions.ts';
import type { FrameReport } from '../render/stage.ts';
import type { Timeline } from '../schema/timeline.ts';

const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/** Right column and bottom strip are covered by the app's buttons and description. */
export const SAFE = { left: 0.04, right: 0.88, top: 0.1, bottom: 0.82 };

/** Judge framing, captions, lip activity and prop contact from per-frame reports. */
export function checkLayout(tl: Timeline, frames: FrameReport[], W: number, H: number): Check[] {
  const unsafe: string[] = [];
  const covered: string[] = [];
  const cropped: string[] = [];
  const gaps: string[] = [];
  const lips: string[] = [];
  const shut: string[] = [];
  for (const f of frames) {
    const shot = tl.shots[f.shot];
    const at = `${shot.beatId}@${f.frame}`;
    const who = f.actors[shot.camera.target];
    if (f.caption) {
      const c = f.caption;
      if (
        c.x < SAFE.left * W ||
        c.x + c.w > SAFE.right * W ||
        c.y < SAFE.top * H ||
        c.y + c.h > SAFE.bottom * H
      )
        unsafe.push(at);
      if (who) {
        const a = overlap(c, who.face) / (c.w * c.h);
        if (a > 0.08) covered.push(`${at} ${(a * 100).toFixed(0)}%`);
      }
    }
    if (who) {
      const r = who.face;
      const seen = overlap(r, { x: 0, y: 0, w: W, h: H }) / (r.w * r.h);
      if (seen < 0.88) cropped.push(`${at} ${(seen * 100).toFixed(0)}%`);
    }
    for (const [id, a] of Object.entries(f.actors)) {
      if (a.reachGap > 0.05) gaps.push(`${at} ${id} ${a.reachGap.toFixed(2)} m`);
      const line = tl.lines.find((l) => f.t >= l.start && f.t < l.end);
      const biting = tl.actors[id].clips.some((c) => c.clip === 'bite' && f.t >= c.start && f.t <= c.end);
      if (
        !biting &&
        a.pose.mouth.open > 0.02 &&
        (!line || line.speaker !== id) &&
        !tl.lines.some((l) => l.speaker === id && f.t >= l.start - 0.1 && f.t <= l.end + 0.1)
      )
        lips.push(`${at} ${id}`);
      if (line?.speaker === id && line.words.some((w) => f.t > w.start + 0.05 && f.t < w.end - 0.05))
        shut.push(a.pose.mouth.open > 0.05 ? 'open' : 'shut');
    }
  }
  const c = (name: string, bad: string[], ok: string): Check => ({
    name,
    ok: !bad.length,
    detail: bad.length ? `${bad.length} frames: ${bad.slice(0, 5).join(', ')}` : ok,
  });
  const open = shut.filter((s) => s === 'open').length / Math.max(1, shut.length);
  const sizes = new Set(tl.shots.map((s) => s.camera.preset));
  return [
    c('captions in safe area', unsafe, `${frames.filter((f) => f.caption).length} captioned frames`),
    c('captions clear of face', covered, 'none over the subject'),
    c('subject in frame', cropped, 'faces at least 88% visible'),
    c('hands reach props', gaps, 'contact within 5 cm'),
    c('silent mouths closed', lips, 'no movement outside own lines'),
    {
      name: 'mouth follows speech',
      ok: open > 0.6,
      detail: `open in ${(open * 100).toFixed(0)}% of mid-word samples`,
    },
    { name: 'shot sizes', ok: sizes.size >= 3, detail: [...sizes].join(', ') },
  ];
}

const luminance = (hex: string) => {
  const v = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
