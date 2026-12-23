import type * as THREE from 'three';
import type { mesh } from '../../scene/geometry.ts';
import type { HumanLook } from '../../schema/assets.ts';

/** Everything the parts of a person share while being built. */
export interface HumanKit {
  look: HumanLook;
  palette: Record<string, string>;
  materials: Record<
    'skin' | 'shade' | 'hair' | 'hairLight' | 'fade' | 'top' | 'trim' | 'pants' | 'under',
    THREE.Material
  >;
  /** Origin at the hips. */
  torso: THREE.Group;
  /** Origin at the neck. The front of the face is near z = 0.2. */
  head: THREE.Group;
  jaw: THREE.Group;
  /** Body width multiplier. */
  width: number;
  torsoHeight: number;
  /** Height of the neckline above the hips. */
  neckY: number;
  /** z of the flat chest front, where clothing details sit. */
  front: number;
  add(group: THREE.Group, ...part: Parameters<typeof mesh>): void;
}
