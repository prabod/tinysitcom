/** Capture page. Node drives it through window.engine; frames go back over HTTP as PNG. */

import fontUrl from '../../assets/fonts/LilitaOne.woff2?url';
import type { Timeline } from '../schema/timeline.ts';
import { type FrameReport, Stage } from './stage.ts';

let stage: Stage | undefined;
const live = () => {
  if (!stage) throw new Error('engine.init was not called');
  return stage;
};

const engine = {
  async init(timeline: Timeline, width: number, height: number) {
    await Stage.loadFonts(fontUrl);
    stage = new Stage(document.getElementById('out') as HTMLCanvasElement, timeline, width, height);
    return { gpu: stage.gpu(), fingerprints: stage.fingerprints() };
  },
  /** Render one frame, upload it, and return once the server has it on disk. */
  async capture(n: number): Promise<void> {
    live().renderFrame(n);
    const blob = await new Promise<Blob>((ok, fail) =>
      live().canvas.toBlob((b) => (b ? ok(b) : fail(new Error('PNG encoding failed'))), 'image/png'),
    );
    const res = await fetch(`/__frame/${n}`, { method: 'POST', body: blob });
    if (!res.ok) throw new Error(`Frame ${n} upload failed: ${res.status}`);
  },
  /** SHA-256 of the decoded pixels. */
  async hash(n: number): Promise<string> {
    live().renderFrame(n);
    const c = live().canvas;
    const px = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', px))]
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  },
  /** Labelled grid of representative frames. */
  async contactSheet(items: { frame: number; label: string }[], cols: number): Promise<void> {
    const cw = 324;
    const ch = 576;
    const bar = 46;
    const rows = Math.ceil(items.length / cols);
    const c = document.createElement('canvas');
    c.width = cols * cw;
    c.height = rows * (ch + bar);
    const g = c.getContext('2d')!;
    g.fillStyle = '#15201f';
    g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = 'high';
    g.textBaseline = 'middle';
    items.forEach((it, i) => {
      const x = (i % cols) * cw;
      const y = Math.floor(i / cols) * (ch + bar);
      live().renderFrame(it.frame);
      g.drawImage(live().canvas, x, y, cw, ch);
      let px = 20;
      do g.font = `${px}px "Lilita One"`;
      while (g.measureText(it.label).width > cw - 20 && --px > 9);
      g.fillStyle = '#fffaf0';
      g.fillText(it.label, x + 10, y + ch + bar / 2);
    });
    const blob = await new Promise<Blob>((ok, fail) =>
      c.toBlob((b) => (b ? ok(b) : fail(new Error('PNG encoding failed'))), 'image/png'),
    );
    if (!(await fetch('/__frame/999999', { method: 'POST', body: blob })).ok)
      throw new Error('Contact sheet upload failed');
  },
  inspect(frames: number[]): FrameReport[] {
    return frames.map((n) => live().inspectFrame(n));
  },
};
export type Engine = typeof engine;
declare global {
  interface Window {
    engine: Engine;
  }
}
window.engine = engine;
