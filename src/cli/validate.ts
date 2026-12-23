import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compileJob } from '../pipeline/job.ts';
import { GL_BACKENDS } from '../render/browser.ts';
import { validateJob } from '../validation/validate.ts';
import { oneOf, parseArgs } from './args.ts';
import { main } from './main.ts';

await main(async () => {
  const args = parseArgs(process.argv.slice(2), {
    episode: 'string',
    speech: 'string',
    lipsync: 'string',
    gl: 'string',
    out: 'string',
  });
  if (!args.episode) throw new Error('Usage: npm run validate -- --episode episodes/cafe-01.json');
  const gl = oneOf('--gl', args.gl ?? process.env.RENDER_GL ?? 'gpu', GL_BACKENDS);
  const job = await compileJob({
    episodePath: args.episode,
    speech: args.speech,
    lipSync: args.lipsync,
    outRoot: args.out,
  });
  const { episodeId, fixtureSpeech } = job.compiled.timeline;
  const checks = await validateJob(job, gl);
  writeFileSync(
    join(job.outDir, 'validation.json'),
    JSON.stringify({ episodeId, fixtureSpeech, checks }, null, 2),
  );
  for (const c of checks) console.log(`${c.ok ? 'ok  ' : 'FAIL'}  ${c.name.padEnd(28)} ${c.detail}`);
  const failed = checks.filter((c) => !c.ok).length;
  if (failed) throw new Error(`${failed} of ${checks.length} checks failed for ${episodeId}`);
  console.log(`\n${checks.length} checks passed for ${episodeId}`);
});
