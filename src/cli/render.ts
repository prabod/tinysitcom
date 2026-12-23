import { compileJob } from '../pipeline/job.ts';
import { PRESETS, type Preset, renderJob } from '../pipeline/render.ts';
import { GL_BACKENDS } from '../render/browser.ts';
import { oneOf, parseArgs } from './args.ts';
import { main } from './main.ts';

await main(async () => {
  const args = parseArgs(process.argv.slice(2), {
    episode: 'string',
    preset: 'string',
    speech: 'string',
    lipsync: 'string',
    gl: 'string',
    workers: 'string',
    out: 'string',
    'allow-fixture': 'flag',
    'keep-frames': 'flag',
  });
  if (!args.episode)
    throw new Error('Usage: npm run render -- --episode episodes/cafe-01.json [--preset draft|final]');
  const preset = oneOf('preset', args.preset ?? 'draft', Object.keys(PRESETS) as Preset[]);
  const gl = oneOf('--gl', args.gl ?? process.env.RENDER_GL ?? 'gpu', GL_BACKENDS);
  const workers = args.workers === undefined ? undefined : Number(args.workers);
  if (workers !== undefined && !(Number.isInteger(workers) && workers >= 1 && workers <= 16))
    throw new Error('--workers must be 1-16');

  const job = await compileJob({
    episodePath: args.episode,
    speech: args.speech,
    lipSync: args.lipsync,
    outRoot: args.out,
  });
  const { timeline } = job.compiled;
  const log = (message: string) => console.log(`[${timeline.episodeId}] ${message}`);
  log(`${timeline.durationSec.toFixed(2)} s, ${timeline.totalFrames} frames, ${timeline.shots.length} shots`);
  const { output, performance } = await renderJob(job, {
    preset,
    gl,
    workers,
    allowFixture: args['allow-fixture'],
    keepFrames: args['keep-frames'],
    log,
  });
  const speed = performance.renderFps === null ? 'cached' : `${performance.renderFps} fps`;
  log(`${output.path}  ${(output.bytes / 1e6).toFixed(1)} MB, ${speed}`);
});
