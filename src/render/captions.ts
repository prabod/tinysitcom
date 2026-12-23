import { lastAt } from '../animation/math.ts';
import { CHARACTERS, need } from '../registry.ts';
import type { Caption, CaptionStyle, Timeline } from '../schema/timeline.ts';

export const FONT = 'Lilita One';
export const OUTLINE = '#1b1512',
  PLAIN = '#fffaf0';
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
type Measure = (text: string, px: number) => number;
interface Placed {
  text: string;
  x: number;
  y: number;
  w: number;
  index: number;
}
export interface CaptionLayout {
  px: number;
  lineHeight: number;
  words: Placed[];
  lines: number;
  rect: Rect;
}

/** Highlight colour for a cast member's captions. */
export function captionColor(tl: Timeline, speaker: string): string {
  const { asset } = tl.cast.find((c) => c.id === speaker)!;
  return need(CHARACTERS, asset, 'character').captionColor;
}

export function captionAt(captions: Caption[], t: number): Caption | undefined {
  const c = captions[lastAt(captions, t, (x) => x.start)];
  return c && t < c.end ? c : undefined;
}

/** Break into at most two balanced lines inside the safe width, shrinking only if one line cannot hold it. */
export function layoutCaption(
  words: string[],
  style: CaptionStyle,
  W: number,
  H: number,
  measure: Measure,
): CaptionLayout {
  const left = style.left * W;
  const max = (1 - style.left - style.right) * W;
  let px = Math.round(W * 0.086 * style.fontScale);
  let split = words.length;
  const space = () => measure(' ', px) * 1.5;
  const width = (ws: string[]) =>
    ws.reduce((s, w) => s + measure(w, px), 0) + space() * Math.max(0, ws.length - 1);
  for (; ; px -= 2) {
    if (width(words) <= max) {
      split = words.length;
      break;
    }
    let best = Infinity;
    for (let i = 1; i < words.length; i++) {
      const w = Math.max(width(words.slice(0, i)), width(words.slice(i)));
      if (w < best) {
        best = w;
        split = i;
      }
    }
    if (best <= max) break;
    if (px < W * 0.035) throw new Error(`Caption cannot fit the safe area: "${words.join(' ')}"`);
  }
  const lines = split < words.length ? [words.slice(0, split), words.slice(split)] : [words];
  const lh = px * 1.12;
  const cx = left + max / 2;
  const top = style.centerY * H - (lines.length * lh) / 2;
  const placed: Placed[] = [];
  let index = 0;
  let minX = W;
  let maxX = 0;
  lines.forEach((ws, li) => {
    const w = width(ws);
    let x = cx - w / 2;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x + w);
    for (const text of ws) {
      const ww = measure(text, px);
      placed.push({ text, x, y: top + lh * (li + 0.5), w: ww, index: index++ });
      x += ww + space();
    }
  });
  const pad = px * 0.09;
  return {
    px,
    lineHeight: lh,
    words: placed,
    lines: lines.length,
    rect: { x: minX - pad, y: top, w: maxX - minX + pad * 2, h: lines.length * lh },
  };
}

export const canvasMeasure =
  (g: CanvasRenderingContext2D): Measure =>
  (text, px) => {
    g.font = `${px}px "${FONT}"`;
    return g.measureText(text).width;
  };

export function drawCaption(
  g: CanvasRenderingContext2D,
  tl: Timeline,
  t: number,
  W: number,
  H: number,
): Rect | null {
  const cap = captionAt(tl.captions, t);
  if (!cap) return null;
  const lay = layoutCaption(
    cap.words.map((w) => w.text),
    tl.captionStyle,
    W,
    H,
    canvasMeasure(g),
  );
  const active = lastAt(cap.words, t, (w) => w.start);
  const accent = captionColor(tl, cap.speaker);
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  g.lineJoin = 'round';
  // Outlines first, so no word's stroke covers its neighbour.
  for (const pass of ['stroke', 'fill'] as const)
    for (const w of lay.words) {
      const on = w.index === active;
      const word = cap.words[w.index];
      const pop = on
        ? 1 + 0.07 * Math.exp(-Math.max(0, t - word.start) * 11) + (word.emphasis ? 0.04 : 0)
        : 1;
      g.save();
      g.translate(w.x + w.w / 2, w.y);
      g.scale(pop, pop);
      g.font = `${lay.px}px "${FONT}"`;
      if (pass === 'stroke') {
        g.strokeStyle = OUTLINE;
        g.lineWidth = lay.px * 0.2;
        g.strokeText(w.text, 0, lay.px * 0.045);
      } else {
        g.fillStyle = on ? accent : PLAIN;
        g.fillText(w.text, 0, 0);
      }
      g.restore();
    }
  return lay.rect;
}
