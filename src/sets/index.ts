/** Code that builds each set's geometry, keyed by the `builder` field in `assets/sets/*.json`. */
import { buildOfficeKitchen } from './office-kitchen.ts';
import type { SetBuilder } from './types.ts';

export const SET_BUILDERS: Record<string, SetBuilder> = {
  officeKitchen: buildOfficeKitchen,
};
