/** Compiled job → finished MP4, with a contact sheet and a manifest that says how it was made. */
import { existsSync, mkdirSync, renameSync, rmSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { mixTimeline } from '../audio/mix.ts';
import { masterAudio } from '../export/audio.ts';
import { encode } from '../export/ffmpeg.ts';
import { checkMedia } from '../export/media.ts';
import { sheetFrames } from '../export/sheet.ts';
import { defaultWorkers, framePath, type GlBackend, RenderHost } from '../render/browser.ts';
import { hashOf } from '../util/hash.ts';
import type { Job } from './job.ts';
import { buildManifest, type RenderManifest, writeManifest } from './manifest.ts';
import { engineHash } from './provenance.ts';

export interface FrameSize {
  width: number;
  height: number;
}
export const PRESETS = {
  draft: { width: 540, height: 960 },
  final: { width: 1080, height: 1920 },
} satisfies Record<string, FrameSize>;
export type Preset = keyof typeof PRESETS;

export interface RenderOptions {
  preset: Preset;
  gl: GlBackend;
  workers?: number;
  /** Let a final render use the test voice. */
  allowFixture?: boolean;
  keepFrames?: boolean;
  log?: (message: string) => void;
}

export async function renderJob(job: Job, options: RenderOptions): Promise<RenderManifest> {
  const { preset, gl, log = () => {} } = options;
  const { timeline, audio } = job.compiled;
  const size = PRESETS[preset];
  if (timeline.fixtureSpeech && preset === 'final' && !options.allowFixture)
    throw new Error(
      'This job uses fixture speech, which is for tests. Pick a real provider for a final render, or pass --allow-fixture.',
    );
  const clock = new StageClock(job.compileSec);
  const memory = watchMemory();
  let host: RenderHost | undefined;
  try {
    const master = await clock.time('audio', () => masterAudio(mixTimeline(timeline, audio), job.outDir));
    log(`audio: ${master.after.integratedLufs} LUFS, ${master.after.truePeakDb} dBTP`);

    const engine = engineHash();
    const renderer = await RenderHost.open(gl);
    host = renderer;
    // Loads the page once, so that the GPU name is known before it goes into the cache key.
    await (await renderer.page(timeline, size.width, size.height)).close();

    const { gpu, browserVersion: browser } = renderer;
    const framesDir = join(
      '.cache/frames',
      hashOf({ tl: timeline, engine: engine.engine, size, gpu, browser }),
    );
    const workers = options.workers ?? defaultWorkers();
    const missing = missingFrames(framesDir, timeline.totalFrames, size);
    if (missing.length < timeline.totalFrames)
      log(`frames: reusing ${timeline.totalFrames - missing.length}`);
    await clock.time('frames', () =>
      renderer.capture(timeline, size.width, size.height, framesDir, missing, {
        workers,
        deadline: job.budget.deadline,
        onProgress: everyTenth(missing.length, (done) => log(`frames: ${done}/${missing.length}`)),
      }),
    );

    // If encoding fails the frames stay in place, so the next run starts here.
    const output = join(job.outDir, `${preset}.mp4`);
    const unfinished = join(job.outDir, `.${preset}.tmp.mp4`);
    await clock.time('encode', () =>
      encode({
        framesDir,
        fps: timeline.fps,
        frames: timeline.totalFrames,
        audio: master.path,
        out: unfinished,
        draft: preset === 'draft',
      }),
    );
    renameSync(unfinished, output);

    const sheet = { path: join(job.outDir, 'contact-sheet.png'), frames: sheetFrames(timeline) };
    await clock.time('contactSheet', () => renderer.contactSheet(timeline, sheet.frames, sheet.path));
    const checks = await clock.time('mediaChecks', () => checkMedia(output, timeline, size));
    if (!options.keepFrames) rmSync(framesDir, { recursive: true, force: true });

    const manifest = await buildManifest({
      job,
      preset,
      size,
      gl,
      workers,
      output,
      sheet,
      checks,
      engine,
      loudness: master,
      host: renderer,
      framesRendered: missing.length,
      stageSeconds: clock.seconds,
      peakMemoryBytes: memory.peak(),
    });
    writeManifest(manifest, job.outDir);
    const failed = checks.filter((c) => !c.ok);
    if (failed.length)
      throw new Error(
        `Rendered file failed checks:\n${failed.map((c) => `  ${c.name}: ${c.detail}`).join('\n')}`,
      );
    return manifest;
  } finally {
    memory.stop();
    await host?.close();
  }
}

/** Frames not yet on disk. Creates the folder and makes sure they will fit. */
function missingFrames(dir: string, total: number, { width, height }: FrameSize): number[] {
  mkdirSync(dir, { recursive: true });
  const missing = Array.from({ length: total }, (_, n) => n).filter((n) => !existsSync(framePath(dir, n)));
  const disk = statfsSync(dir);
  const needed = missing.length * width * height * 1.2 + 1e9;
  if (disk.bavail * disk.bsize < needed)
    throw new Error(`Not enough disk space for ${missing.length} frames`);
  return missing;
}

/** Turns a per-item callback into one that fires at each 10% step. */
function everyTenth(total: number, report: (done: number) => void) {
  let shown = 0;
  return (done: number) => {
    const step = Math.floor((done / total) * 10);
    if (step <= shown) return;
    shown = step;
    report(done);
  };
}

class StageClock {
  readonly seconds: Record<string, number>;
  constructor(compile: number) {
    this.seconds = { compile };
  }
  async time<T>(stage: string, work: () => T | Promise<T>): Promise<T> {
    const start = performance.now();
    try {
      return await work();
    } finally {
      this.seconds[stage] = (performance.now() - start) / 1000;
    }
  }
}

function watchMemory() {
  let peak = 0;
  const timer = setInterval(() => {
    peak = Math.max(peak, process.memoryUsage().rss);
  }, 200);
  timer.unref();
  return { peak: () => peak, stop: () => clearInterval(timer) };
}
