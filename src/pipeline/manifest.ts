/** Record written beside every render: what it contains, what made it, and how it measured up. */
import { statSync, writeFileSync } from 'node:fs';
import { arch, cpus, platform, totalmem } from 'node:os';
import { join } from 'node:path';
import type { masterAudio } from '../export/audio.ts';
import { run } from '../export/ffmpeg.ts';
import type { Check } from '../export/media.ts';
import type { GlBackend, RenderHost } from '../render/browser.ts';
import { hashOf } from '../util/hash.ts';
import type { Job } from './job.ts';
import type { engineHash } from './provenance.ts';
import type { FrameSize, Preset } from './render.ts';

interface ManifestInput {
  job: Job;
  preset: Preset;
  size: FrameSize;
  gl: GlBackend;
  workers: number;
  output: string;
  sheet: { path: string; frames: { frame: number; label: string }[] };
  checks: Check[];
  engine: ReturnType<typeof engineHash>;
  loudness: Awaited<ReturnType<typeof masterAudio>>;
  host: RenderHost;
  framesRendered: number;
  stageSeconds: Record<string, number>;
  peakMemoryBytes: number;
}
export type RenderManifest = Awaited<ReturnType<typeof buildManifest>>;

const round = (value: number, digits: number) => Number(value.toFixed(digits));

export async function buildManifest(input: ManifestInput) {
  const { job, preset, size, host, loudness, stageSeconds, framesRendered } = input;
  const { timeline, audio } = job.compiled;
  const takes = [...audio.values()];
  const voiceOf = (actor: string) => {
    const line = timeline.lines.find((l) => l.speaker === actor);
    return line ? (audio.get(line.audioKey)?.voice ?? null) : null;
  };
  const ffmpeg = await run('ffmpeg', ['-version']);
  return {
    version: 1,
    episodeId: timeline.episodeId,
    title: timeline.title,
    preset,
    createdAt: new Date().toISOString(),
    invocation: `npm run render -- --episode <file> --preset ${preset}`,
    output: {
      path: input.output,
      bytes: statSync(input.output).size,
      ...size,
      fps: timeline.fps,
      frames: timeline.totalFrames,
      durationSec: timeline.durationSec,
    },
    provenance: {
      method: 'Every frame drawn by the Three.js engine from timeline.json. No generated or stock video.',
      timelineHash: hashOf(timeline),
      engineHash: input.engine.engine,
      assetHashes: input.engine.assets,
      characters: host.fingerprints,
    },
    speech: {
      provider: takes[0]?.voice.provider ?? null,
      fixture: timeline.fixtureSpeech,
      voices: Object.fromEntries(timeline.cast.map((c) => [c.id, voiceOf(c.id)])),
      timing: [...new Set(takes.map((t) => t.timingSource))],
      lipSync: [...new Set(takes.map((t) => t.lipSource))],
      cachedLines: takes.filter((t) => t.cached).length,
      lines: takes.length,
    },
    audio: { gainDb: round(loudness.gainDb, 2), before: loudness.before, after: loudness.after },
    performance: {
      stageSeconds: Object.fromEntries(Object.entries(stageSeconds).map(([k, v]) => [k, round(v, 2)])),
      framesRendered,
      renderFps: framesRendered ? round(framesRendered / stageSeconds.frames, 1) : null,
      workers: input.workers,
      nodePeakRssMb: Math.round(input.peakMemoryBytes / 1e6),
      note: 'Memory covers the Node process, not Chromium.',
    },
    environment: {
      platform: `${platform()} ${arch()}`,
      cpu: cpus()[0]?.model,
      memoryGb: Math.round(totalmem() / 2 ** 30),
      node: process.version,
      chromium: host.browserVersion,
      gl: input.gl,
      gpu: host.gpu,
      ffmpeg: ffmpeg.stdout.split('\n')[0],
    },
    spend: { providerRequests: job.budget.requests, usd: job.budget.spendUsd },
    contactSheet: input.sheet,
    checks: input.checks,
  };
}

/** Drafts get their own file, so they never overwrite the record of a final render. */
export function writeManifest(manifest: RenderManifest, dir: string) {
  const name =
    manifest.preset === 'final' ? 'render-manifest.json' : `render-manifest.${manifest.preset}.json`;
  writeFileSync(join(dir, name), JSON.stringify(manifest, null, 2));
}
