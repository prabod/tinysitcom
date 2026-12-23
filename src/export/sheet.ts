import type { Timeline } from '../schema/timeline.ts';

/** One or two frames per shot, labelled by what they show. Always covers establishing, speaking, gesture and reaction. */
export function sheetFrames(tl: Timeline): { frame: number; label: string }[] {
  const out: { frame: number; label: string }[] = [];
  const at = (t: number) => Math.min(tl.totalFrames - 1, Math.max(0, Math.round(t * tl.fps)));
  for (const s of tl.shots) {
    const line = tl.lines.find((l) => l.beatId === s.beatId);
    const g = Object.entries(tl.actors).flatMap(([id, a]) =>
      a.clips
        .filter((c) => c.clip === 'gesture' && c.start >= s.start && c.start < s.end)
        .map((c) => ({ id, ...c })),
    )[0];
    const preset = s.camera.preset.replace('_', ' ');
    if (line) {
      // Widest mouth of the line, so speech is visible in a still.
      const cue = tl.actors[line.speaker].mouth
        .filter(
          (m) =>
            m.start >= line.start &&
            m.end <= Math.min(line.end + 0.1, s.end) &&
            (m.viseme === 'wide' || m.viseme === 'ao' || m.viseme === 'small'),
        )
        .sort(
          (a, b) =>
            (b.viseme === 'wide' ? 1 : 0) - (a.viseme === 'wide' ? 1 : 0) ||
            b.end - b.start - (a.end - a.start),
        )[0];
      out.push({
        frame: at(cue ? (cue.start + cue.end) / 2 : (line.start + line.end) / 2),
        label: `${preset}: ${line.speaker} speaking`,
      });
      if (g)
        out.push({
          frame: at(Math.min(s.end - 0.05, g.start + Math.min(0.55, (g.end - g.start) / 2))),
          label: `${preset}: ${g.id} ${g.variant} gesture`,
        });
      const quiet = s.end - line.words.at(-1)!.end;
      if (quiet > 0.6) out.push({ frame: at(s.end - quiet * 0.35), label: `${preset}: reaction` });
    } else out.push({ frame: at(s.start + (s.end - s.start) * 0.65), label: `${preset}: ${s.beatId}` });
  }
  return out.sort((a, b) => a.frame - b.frame);
}
