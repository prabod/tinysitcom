/** Every automatic check on a compiled job and whatever has been rendered from it. */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { type Check, checkMedia } from '../export/media.ts';
import type { Job } from '../pipeline/job.ts';
import { PRESETS } from '../pipeline/render.ts';
import { type GlBackend, RenderHost } from '../render/browser.ts';
import { captionColor, OUTLINE, PLAIN } from '../render/captions.ts';
import type { Timeline } from '../schema/timeline.ts';
import { checkLayout, contrast } from './layout.ts';

export async function validateJob(job: Job, gl: GlBackend): Promise<Check[]> {
  const { timeline } = job.compiled;
  const checks: Check[] = [
    {
      name: 'schema and timeline',
      ok: true, // Compiling throws if either is wrong.
      detail: `${timeline.durationSec.toFixed(2)} s, ${timeline.shots.length} shots, ${timeline.captions.length} captions`,
    },
    checkContrast(timeline),
  ];
  const host = await RenderHost.open(gl);
  try {
    const { width, height } = PRESETS.draft;
    const everyOther = Array.from({ length: Math.ceil(timeline.totalFrames / 2) }, (_, i) => i * 2);
    const reports = await host.inspect(timeline, width, height, everyOther);
    checks.push(...checkLayout(timeline, reports, width, height), await checkOrder(host, timeline));
  } finally {
    await host.close();
  }
  for (const [preset, size] of Object.entries(PRESETS)) {
    const file = join(job.outDir, `${preset}.mp4`);
    if (!existsSync(file)) continue;
    const media = await checkMedia(file, timeline, size);
    checks.push(...media.map((c) => ({ ...c, name: `${preset}: ${c.name}` })));
  }
  return checks;
}

function checkContrast(timeline: Timeline): Check {
  const colours = [PLAIN, ...timeline.cast.map((c) => captionColor(timeline, c.id))];
  const lowest = Math.min(...colours.map((c) => contrast(c, OUTLINE)));
  return { name: 'caption contrast', ok: lowest >= 4.5, detail: `${lowest.toFixed(1)}:1 against outline` };
}

/** Draw the same frames forwards in one page and shuffled in another. Any hidden state changes a hash. */
async function checkOrder(host: RenderHost, timeline: Timeline): Promise<Check> {
  const { width, height } = PRESETS.draft;
  const frames = timeline.shots.map((s) => Math.floor((s.startFrame + s.endFrame) / 2));
  const shuffled = [...frames].sort((a, b) => ((a * 7919) % 101) - ((b * 7919) % 101));
  const [forward, mixed] = await Promise.all([
    host.hashes(timeline, width, height, frames),
    host.hashes(timeline, width, height, shuffled),
  ]);
  const differ = frames.filter((n, i) => forward[i] !== mixed[shuffled.indexOf(n)]);
  return {
    name: 'frame-order independence',
    ok: !differ.length,
    detail: differ.length ? `frames differ: ${differ.join(', ')}` : `${frames.length} frames identical`,
  };
}
