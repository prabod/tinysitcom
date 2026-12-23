/** Code that builds each character's model, keyed by the `builder` field in `assets/characters/*.json`. */
import type { CharacterAsset } from '../schema/assets.ts';
import { buildCockatoo } from './cockatoo.ts';
import { buildHuman } from './human/index.ts';
import type { CharacterRig } from './rig.ts';
import { buildWombat } from './wombat.ts';

export type CharacterBuilder = (asset: CharacterAsset) => CharacterRig;

export const CHARACTER_BUILDERS: Record<string, CharacterBuilder> = {
  wombat: buildWombat,
  cockatoo: buildCockatoo,
  human: buildHuman,
};
