import { mkdirSync, renameSync, rmdirSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { type Browser, chromium, type Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import type { Timeline } from '../schema/timeline.ts';
import type { FrameReport } from './stage.ts';

export const GL_BACKENDS = ['gpu', 'software'] as const;
export type GlBackend = (typeof GL_BACKENDS)[number];
export const framePath = (dir: string, n: number) => join(dir, `${String(n).padStart(6, '0')}.png`);

/** Launch flags per backend. Software (SwiftShader) is slower but does not depend on the host GPU. */
function launchArgs(gl: GlBackend): string[] {
  if (gl === 'software')
    return ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  return process.platform === 'darwin'
    ? ['--use-angle=metal', '--ignore-gpu-blocklist']
    : ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu'];
}

export class RenderHost {
  readonly #server: ViteDevServer;
  readonly #browser: Browser;
  readonly #url: string;
  #framesDir = '';
  gpu = '';
  fingerprints: Record<string, { asset: string; meshes: number; vertices: number; names: string }> = {};
  readonly browserVersion: string;
  private constructor(server: ViteDevServer, browser: Browser, url: string) {
    this.#server = server;
    this.#browser = browser;
    this.#url = url;
    this.browserVersion = browser.version();
  }

  static async open(gl: GlBackend): Promise<RenderHost> {
    let host: RenderHost | undefined;
    const server = await createServer({
      root: process.cwd(),
      configFile: false,
      logLevel: 'error',
      appType: 'mpa',
      cacheDir: '.cache/vite-render',
      optimizeDeps: { entries: ['player.html'] },
      server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
      plugins: [
        {
          name: 'frame-sink',
          configureServer(s) {
            s.middlewares.use('/__frame/', (req, res) => host!.#receive(req, res));
          },
        },
      ],
    });
    await server.listen();
    const address = server.httpServer!.address();
    if (!address || typeof address === 'string') throw new Error('Render server has no port');
    let browser: Browser;
    try {
      browser = await chromium.launch({ headless: true, args: launchArgs(gl) });
    } catch (e) {
      await server.close();
      throw new Error(
        `Chromium did not start. Run "npx playwright install chromium".\n${(e as Error).message}`,
      );
    }
    host = new RenderHost(server, browser, `http://127.0.0.1:${address.port}/player.html`);
    return host;
  }

  #receive(req: IncomingMessage, res: ServerResponse) {
    const n = Number(/^\/?(\d+)$/.exec(req.url ?? '')?.[1] ?? NaN);
    const chunks: Buffer[] = [];
    if (req.method !== 'POST' || !Number.isInteger(n) || !this.#framesDir) {
      res.statusCode = 400;
      res.end();
      return;
    }
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      // Write then rename, so an interrupted run never leaves a partial frame that looks finished.
      const path = framePath(this.#framesDir, n);
      const tmp = `${path}.tmp`;
      try {
        writeFileSync(tmp, Buffer.concat(chunks));
        renameSync(tmp, path);
        res.statusCode = 204;
      } catch (e) {
        res.statusCode = 500;
        console.error(`Could not store frame ${n}: ${(e as Error).message}`);
      }
      res.end();
    });
  }

  async page(timeline: Timeline, width: number, height: number): Promise<Page> {
    const page = await this.#browser.newPage({ viewport: { width: 400, height: 400 }, deviceScaleFactor: 1 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto(this.#url);
    try {
      await page.waitForFunction(() => 'engine' in window, undefined, { timeout: 30_000 });
    } catch {
      throw new Error(`Player did not load: ${errors.join('; ') || 'timeout'}`);
    }
    const info = await page.evaluate(
      ([tl, w, h]) => window.engine.init(tl as Timeline, w as number, h as number),
      [timeline, width, height] as const,
    );
    if (errors.length) throw new Error(`Player error: ${errors.join('; ')}`);
    this.gpu = info.gpu;
    this.fingerprints = info.fingerprints;
    return page;
  }

  /** Render frames across several pages. Frames are independent, so workers just pull the next number. */
  async capture(
    timeline: Timeline,
    width: number,
    height: number,
    dir: string,
    frames: number[],
    opts: { workers: number; deadline: number; onProgress?: (done: number) => void },
  ): Promise<void> {
    mkdirSync(dir, { recursive: true });
    this.#framesDir = dir;
    let next = 0;
    let done = 0;
    const work = async () => {
      const page = await this.page(timeline, width, height);
      try {
        while (next < frames.length) {
          if (Date.now() > opts.deadline)
            throw new Error('Job time limit reached; finished frames are kept and will be reused');
          const n = frames[next++];
          await page.evaluate((i) => window.engine.capture(i), n);
          opts.onProgress?.(++done);
        }
      } finally {
        await page.close();
      }
    };
    const results = await Promise.allSettled(
      Array.from({ length: Math.max(1, Math.min(opts.workers, frames.length)) }, work),
    );
    const bad = results.find((r) => r.status === 'rejected');
    if (bad) throw (bad as PromiseRejectedResult).reason;
  }
  async inspect(timeline: Timeline, width: number, height: number, frames: number[]): Promise<FrameReport[]> {
    const page = await this.page(timeline, width, height);
    try {
      return await page.evaluate((f) => window.engine.inspect(f), frames);
    } finally {
      await page.close();
    }
  }
  async hashes(timeline: Timeline, width: number, height: number, frames: number[]): Promise<string[]> {
    const page = await this.page(timeline, width, height);
    const out: string[] = [];
    try {
      for (const n of frames) out.push(await page.evaluate((i) => window.engine.hash(i), n));
      return out;
    } finally {
      await page.close();
    }
  }
  async contactSheet(
    timeline: Timeline,
    items: { frame: number; label: string }[],
    out: string,
    cols = 4,
  ): Promise<void> {
    const dir = join(out, '..', '.sheet');
    mkdirSync(dir, { recursive: true });
    this.#framesDir = dir;
    const page = await this.page(timeline, timeline.width, timeline.height);
    try {
      await page.evaluate(([i, c]) => window.engine.contactSheet(i, c), [items, cols] as const);
    } finally {
      await page.close();
    }
    renameSync(framePath(dir, 999999), out);
    rmdirSync(dir);
  }
  async close() {
    await this.#browser.close();
    await this.#server.close();
  }
}
export const defaultWorkers = () => Math.max(1, Math.min(6, Math.floor(availableParallelism() / 3)));
