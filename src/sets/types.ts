import type * as THREE from 'three';
import type { Lighting } from '../schema/assets.ts';

export interface SetInstance {
  group: THREE.Group;
  /** Movable and stateful props by registry ID. */
  props: Record<string, THREE.Object3D>;
  /** Animate stateful props. Must depend only on `t` and the states. */
  update(t: number, state: (prop: string) => { state: string; since: number }): void;
}
export type SetBuilder = (lighting: Lighting) => SetInstance;
