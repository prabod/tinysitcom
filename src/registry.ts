/**
 * Every character, set and look the engine knows, by ID. Plain data that loads in Node and in the browser.
 * To add an asset, import its JSON file and list it here.
 */
import cockatoo from '../assets/characters/cockatoo-v1.json' with { type: 'json' };
import gus from '../assets/characters/gus-v1.json' with { type: 'json' };
import moira from '../assets/characters/moira-v1.json' with { type: 'json' };
import teddy from '../assets/characters/teddy-v1.json' with { type: 'json' };
import wombat from '../assets/characters/wombat-v1.json' with { type: 'json' };
import officeKitchen from '../assets/sets/office-kitchen-v1.json' with { type: 'json' };
import type { CharacterAsset, SetAsset } from './schema/assets.ts';

/** JSON imports are typed loosely, so the shapes are checked by `tests/assets.test.ts` instead. */
const byId = <T extends { id: string }>(...items: unknown[]): Record<string, T> =>
  Object.fromEntries((items as T[]).map((item) => [item.id, item]));

export const CHARACTERS = byId<CharacterAsset>(wombat, cockatoo, moira, teddy, gus);
export const SETS = byId<SetAsset>(officeKitchen);

export interface Style {
  /** Output pixels per rendered pixel. Captions always stay at full resolution. */
  pixelScale: number;
  /** Colour levels per channel. */
  levels: number;
  dither: number;
}
export const STYLES: Record<string, Style> = {
  'smoko-retro': { pixelScale: 2, levels: 40, dither: 0.8 },
};

/** Look something up by ID, or fail with the list of known IDs. */
export function need<T>(table: Record<string, T>, id: string, kind: string): T {
  if (!Object.hasOwn(table, id))
    throw new Error(`Unknown ${kind} "${id}". Known: ${Object.keys(table).join(', ')}`);
  return table[id];
}
