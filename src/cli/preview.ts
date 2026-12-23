import { createReadStream, statSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { mixTimeline } from '../audio/mix.ts';
import { masterAudio } from '../export/audio.ts';
import { compileJob } from '../pipeline/job.ts';
import { parseArgs } from './args.ts';
import { main } from './main.ts';

await main(async () => {
  const a = parseArgs(process.argv.slice(2), {
    episode: 'string',
    speech: 'string',
    port: 'string',
    host: 'string',
  });
  if (!a.episode)
    throw new Error(
      'Usage: npm run preview -- --episode episodes/cafe-01.json [--port 5173] [--host 0.0.0.0]',
    );
  const { episode: episodePath, speech } = a;
  const build = async () => {
    const j = await compileJob({ episodePath, speech });
    await masterAudio(mixTimeline(j.compiled.timeline, j.compiled.audio), j.outDir);
    return j;
  };
  let job = await build();
  const server = await createServer({
    root: process.cwd(),
    configFile: false,
    logLevel: 'warn',
    appType: 'mpa',
    cacheDir: '.cache/vite-preview',
    optimizeDeps: { entries: ['preview.html'] },
    server: {
      port: Number(a.port ?? 5173),
      host: a.host ?? '127.0.0.1',
      open: false,
      watch: { ignored: ['**/out/**', '**/.cache/**'] },
    },
    plugins: [
      {
        name: 'preview-api',
        configureServer(s) {
          s.middlewares.use('/api/', async (req, res) => {
            if (req.url === '/timeline') {
              res.setHeader('content-type', 'application/json');
              res.end(JSON.stringify(job.compiled.timeline));
            } else if (req.url === '/mix.wav') {
              const file = join(job.outDir, 'mix.wav');
              const size = statSync(file).size;
              const r = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '');
              const from = r ? Number(r[1]) : 0;
              const to = r?.[2] ? Math.min(size - 1, Number(r[2])) : size - 1;
              if (from > to) {
                res.statusCode = 416;
                res.end();
                return;
              }
              // Range support lets the browser seek.
              res.statusCode = r ? 206 : 200;
              res.setHeader('content-type', 'audio/wav');
              res.setHeader('accept-ranges', 'bytes');
              res.setHeader('content-length', to - from + 1);
              if (r) res.setHeader('content-range', `bytes ${from}-${to}/${size}`);
              createReadStream(file, { start: from, end: to }).pipe(res);
            } else if (req.url === '/compile' && req.method === 'POST') {
              try {
                job = await build();
                res.end('ok');
              } catch (e) {
                res.statusCode = 422;
                res.end((e as Error).message);
              }
            } else {
              res.statusCode = 404;
              res.end();
            }
          });
        },
      },
    ],
  });
  await server.listen();
  const at = server.httpServer!.address();
  console.log(
    `Preview: http://${a.host ?? '127.0.0.1'}:${typeof at === 'object' ? at?.port : ''}/preview.html`,
  );
});
