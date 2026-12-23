import { phonemize } from 'phonemizer';

/** eSpeak output -> the phoneme inventory Kokoro was trained on (misaki's British set). */
const TO_KOKORO: [RegExp, string][] = [
  [/eɪ/g, 'A'],
  [/aɪ/g, 'I'],
  [/aʊ/g, 'W'],
  [/əʊ/g, 'Q'],
  [/ɔɪ/g, 'Y'],
  [/eə/g, 'ɛː'],
  [/iə/g, 'ɪə'],
  [/tʃ/g, 'ʧ'],
  [/dʒ/g, 'ʤ'],
  [/əl(?=$| )/g, 'ᵊl'],
  [/ʲ/g, ''],
  [/ɚ/g, 'əɹ'],
  [/r/g, 'ɹ'],
  [/[xç]/g, 'k'],
  [/ɐ/g, 'ə'],
  [/ɬ/g, 'l'],
  [/\u0303/g, ''],
  [/ʔ/g, 't'],
  [/-/g, ''],
];
const convert = (s: string) => TO_KOKORO.reduce((acc, [re, to]) => acc.replace(re, to), s).trim();

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return row[b.length];
}

/**
 * eSpeak merges some words in context ("of them" -> "əvðəm") and splits others ("co-op").
 * Align its groups back to the source words so every word keeps exact phones and its natural weak form.
 */
export function alignGroups(isolated: string[], groups: string[]): string[] {
  const W = isolated.length;
  const G = groups.length;
  const steps: [number, number][] = [
    [1, 1],
    [2, 1],
    [3, 1],
    [1, 2],
    [1, 3],
  ];
  const cost = Array.from({ length: W + 1 }, () => new Array<number>(G + 1).fill(Infinity));
  const from = Array.from({ length: W + 1 }, () => new Array<[number, number] | null>(G + 1).fill(null));
  cost[0][0] = 0;
  for (let w = 0; w <= W; w++)
    for (let g = 0; g <= G; g++) {
      if (cost[w][g] === Infinity) continue;
      for (const [dw, dg] of steps) {
        if (w + dw > W || g + dg > G) continue;
        const c =
          cost[w][g] +
          editDistance(isolated.slice(w, w + dw).join(''), groups.slice(g, g + dg).join('')) +
          (dw + dg - 2) * 0.1;
        if (c < cost[w + dw][g + dg]) {
          cost[w + dw][g + dg] = c;
          from[w + dw][g + dg] = [dw, dg];
        }
      }
    }
  if (!from[W][G] && W + G > 0) return isolated;
  const out: string[] = new Array(W);
  let w = W;
  let g = G;
  while (w > 0) {
    const [dw, dg] = from[w][g]!;
    const merged = groups.slice(g - dg, g).join('');
    const parts = isolated.slice(w - dw, w);
    let rest = merged;
    for (let i = 0; i < dw; i++) {
      const last = i === dw - 1;
      let cut = rest.length;
      if (!last) {
        let best = Infinity;
        for (let k = 1; k <= rest.length - (dw - i - 1); k++) {
          const c =
            editDistance(parts[i], rest.slice(0, k)) +
            editDistance(parts.slice(i + 1).join(''), rest.slice(k));
          if (c < best) {
            best = c;
            cut = k;
          }
        }
      }
      out[w - dw + i] = rest.slice(0, cut);
      rest = rest.slice(cut);
    }
    w -= dw;
    g -= dg;
  }
  return out;
}

export interface PhonemizedWord {
  text: string;
  phones: string;
  punct: string;
}

/** eSpeak keeps some function words strong in isolation; [mid-phrase, phrase-final] forms. */
const WEAK: Record<string, [string, string]> = { of: ['əv', 'ˈɒv'] };

const PUNCT = /[.,!?;:—…]+$/;

/** Split text into words, each with its in-context phones and any trailing punctuation. */
export async function phonemizeWords(text: string): Promise<PhonemizedWord[]> {
  const clean = text
    .replace(/[’‘]/g, "'")
    .replace(/[“”"]/g, '')
    .replace(/\.\.\./g, '…')
    .replace(/\s+/g, ' ')
    .trim();
  const words = clean
    .split(' ')
    .map((raw) => ({ raw, bare: raw.replace(PUNCT, ''), punct: PUNCT.exec(raw)?.[0]?.slice(-1) ?? '' }))
    .filter((w) => w.bare);
  const out: PhonemizedWord[] = [];
  for (let i = 0; i < words.length; ) {
    let j = i;
    while (j < words.length - 1 && !words[j].punct) j++;
    const chunk = words.slice(i, j + 1);
    const groups = convert((await phonemize(chunk.map((w) => w.bare).join(' '), 'en')).join(' '))
      .split(/\s+/)
      .filter(Boolean);
    let phones = groups;
    if (groups.length !== chunk.length) {
      const isolated: string[] = [];
      for (const w of chunk)
        isolated.push(convert((await phonemize(w.bare, 'en')).join('')).replace(/\s+/g, ''));
      phones = alignGroups(isolated, groups);
    }
    chunk.forEach((w, k) =>
      out.push({
        text: w.raw,
        phones: WEAK[w.bare.toLowerCase()]?.[k < chunk.length - 1 ? 0 : 1] ?? phones[k],
        punct: w.punct,
      }),
    );
    i = j + 1;
  }
  return out;
}
