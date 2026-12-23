import { run } from '../export/ffmpeg.ts';
import { need } from '../registry.ts';
import { GL_BACKENDS, RenderHost } from '../render/browser.ts';
import { smokeTimeline } from '../render/smoke-timeline.ts';
import { SPEECH_PROVIDERS } from '../speech/providers.ts';
import { limitsFrom } from '../util/budget.ts';
import { oneOf } from './args.ts';
import { main } from './main.ts';

/** Check everything a render needs, and say how to fix what is missing. */
await main(async () => {
  let failed = 0;
  const report = (ok: boolean, name: string, detail: string) => {
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name.padEnd(16)} ${detail}`);
  };
  /** Report the returned text, or the error if the check throws. */
  const attempt = async (name: string, check: () => Promise<string>) => {
    try {
      report(true, name, await check());
    } catch (e) {
      report(false, name, (e as Error).message);
    }
  };

  const [major, minor] = process.versions.node.split('.').map(Number);
  report(major > 22 || (major === 22 && minor >= 18), 'node', `${process.version} (needs 22.18+)`);
  for (const tool of ['ffmpeg', 'ffprobe'])
    await attempt(tool, async () => (await run(tool, ['-version'])).stdout.split('\n')[0].slice(0, 60));
  await attempt('encoders', async () => {
    const { stdout } = await run('ffmpeg', ['-hide_banner', '-encoders']);
    if (!/libx264/.test(stdout) || !/ aac /.test(stdout)) throw new Error('ffmpeg needs libx264 and aac');
    return 'libx264 and aac';
  });
  await attempt('renderer', async () => {
    const gl = oneOf('RENDER_GL', process.env.RENDER_GL ?? 'gpu', GL_BACKENDS);
    const host = await RenderHost.open(gl);
    try {
      await (await host.page(smokeTimeline(), 540, 960)).close();
      return `Chromium ${host.browserVersion}, ${gl}: ${host.gpu}`;
    } finally {
      await host.close();
    }
  });
  await attempt('speech', async () => {
    const id = process.env.SPEECH_PROVIDER ?? 'kokoro';
    const { ok, detail } = need(SPEECH_PROVIDERS, id, 'speech provider').status(process.env);
    if (!ok) throw new Error(`${id}: ${detail}`);
    return `${id} (${detail})`;
  });
  await attempt('limits', async () => {
    const l = limitsFrom(process.env);
    return `${l.maxRenderSec} s render, ${l.maxProviderRequests} requests, $${l.maxSpendUsd}, ${l.jobTimeoutSec} s per job`;
  });
  const { LLM_BASE_URL, LLM_MODEL } = process.env;
  const director =
    LLM_BASE_URL && LLM_MODEL ? `${LLM_MODEL} at ${LLM_BASE_URL}` : 'not configured (optional)';
  console.log(`      ${'director'.padEnd(16)} ${director}`);
  if (failed) throw new Error(`${failed} check${failed > 1 ? 's' : ''} failed`);
});
