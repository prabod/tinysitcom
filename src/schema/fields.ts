/** Zod fields shared by episodes and actions. */
import { z } from 'zod';

export const id = z
  .string()
  .regex(/^[a-z][a-z0-9_-]{0,47}$/, 'use lower-case letters, digits, "-" or "_", starting with a letter');

export const seconds = (max: number) => z.number().min(0).max(max);

export const hand = z.enum(['handL', 'handR']);

/** Optional length of an action. Each action supplies its own default. */
export const duration = z.number().min(0.1).max(8).optional();

/** When something happens, relative to its beat. `word:sixth` is the moment that word is spoken. */
const at = z
  .string()
  .regex(
    /^(beat\.(start|end)|dialogue\.(start|end)|word:[A-Za-z'’-]+)$/,
    'use beat.start, beat.end, dialogue.start, dialogue.end or word:<word>',
  );

export const timing = {
  at: at.default('beat.start'),
  offsetSec: z.number().min(-3).max(10).default(0),
};

/** Lower-case word without surrounding punctuation, for matching script words to spoken ones. */
export const bareWord = (word: string) =>
  word
    .replace(/’/g, "'")
    .replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '')
    .toLowerCase();
