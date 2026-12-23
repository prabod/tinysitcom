import type { Caption, CompiledLine } from '../schema/timeline.ts';

type Words = CompiledLine['words'];
/** Words that belong with what follows; a phrase should not end on one. */
const LEANS_FORWARD = new Set([
  'a',
  'an',
  'the',
  'of',
  'in',
  'on',
  'at',
  'for',
  'to',
  'my',
  'your',
  'our',
  'and',
  'or',
  'but',
  'this',
  'that',
  "i'm",
  "i've",
  'is',
  'are',
  'was',
  'were',
  'no',
  'not',
  'with',
  'by',
]);
const MAX_WORDS = 5;
const MAX_CHARS = 25;

/** Split one clause into phrases of 2-5 words, preferring even lengths and natural joins. */
function phrases(clause: Words): Words[] {
  const n = clause.length;
  const best = new Array<number>(n + 1).fill(Infinity);
  const from = new Array<number>(n + 1).fill(0);
  best[0] = 0;
  const chars = (a: number, b: number) =>
    clause
      .slice(a, b)
      .map((w) => w.text)
      .join(' ').length;
  for (let end = 1; end <= n; end++)
    for (let start = Math.max(0, end - MAX_WORDS); start < end; start++) {
      const len = end - start;
      const size = chars(start, end);
      if (size > MAX_CHARS && len > 1) continue;
      const bare = clause[end - 1].text.toLowerCase().replace(/[^a-z']/g, '');
      const cost =
        best[start] +
        1.2 +
        (len === 1 && n > 1 ? 4 : 0) +
        ((size - 16) / 12) ** 2 +
        (end < n && LEANS_FORWARD.has(bare) ? 2 : 0);
      if (cost < best[end]) {
        best[end] = cost;
        from[end] = start;
      }
    }
  const out: Words[] = [];
  for (let e = n; e > 0; e = from[e]) out.unshift(clause.slice(from[e], e));
  return out;
}

export function captionLine(line: CompiledLine, nextStart: number): Caption[] {
  const clauses: Words[] = [[]];
  line.words.forEach((w, i) => {
    clauses.at(-1)!.push(w);
    const next = line.words[i + 1];
    if (next && (/[.!?;:…]$/.test(w.text) || next.start - w.end > 0.35)) clauses.push([]);
  });
  const groups = clauses.flatMap(phrases);
  return groups.map((words, i) => {
    const after = groups[i + 1]?.[0].start ?? nextStart;
    const end = words.at(-1)!.end;
    // Stay up across short gaps to avoid flicker; clear during real pauses.
    return {
      speaker: line.speaker,
      start: words[0].start,
      end: Math.min(after, after - end < 0.3 ? after : end + 0.3),
      words,
    };
  });
}
