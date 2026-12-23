/** Every action an episode can use. To add one, write its definition and list it here. */
import { z } from 'zod';
import type { ActionDefinition, ClipAnimator } from './define.ts';
import { blink, expression, lookAt } from './face.ts';
import { gesture } from './gesture.ts';
import { headTilt, leanIn, nod, shakeHead } from './head.ts';
import { freeze, sit, turn, walk } from './move.ts';
import { bite, grab, moveProp, place } from './props.ts';
import { react } from './react.ts';
import { slap } from './slap.ts';

const DEFINITIONS = [
  lookAt,
  expression,
  walk,
  turn,
  sit,
  headTilt,
  gesture,
  freeze,
  blink,
  nod,
  shakeHead,
  leanIn,
  react,
  moveProp,
  grab,
  place,
  bite,
  slap,
] as const;

type Definition = (typeof DEFINITIONS)[number];
type SchemasOf<T extends readonly { schema: z.ZodType }[]> = { [K in keyof T]: T[K]['schema'] };

export const ActionSchema = z.discriminatedUnion(
  'clip',
  DEFINITIONS.map((d) => d.schema) as unknown as SchemasOf<typeof DEFINITIONS>,
);
export type Action = z.output<Definition['schema']>;

/** An action definition whose exact field types are not known. */
export type AnyAction = Omit<ActionDefinition<string, z.ZodRawShape>, 'check' | 'compile'> & {
  check?(action: Action): string | undefined;
  compile(action: Action, ctx: Parameters<Definition['compile']>[1]): number;
};
export const ACTIONS: ReadonlyMap<string, AnyAction> = new Map(
  DEFINITIONS.map((d) => [d.name, d as unknown as AnyAction]),
);

export const CLIP_ANIMATORS: ReadonlyMap<string, ClipAnimator> = collectAnimators();

function collectAnimators() {
  const all = new Map<string, ClipAnimator>();
  for (const definition of ACTIONS.values())
    for (const [name, animate] of Object.entries(definition.clips ?? {})) {
      if (all.has(name)) throw new Error(`Two actions define the clip "${name}"`);
      all.set(name, animate);
    }
  return all;
}
