/** Pieces shared by several character builders. */
import * as THREE from 'three';
import { cyl, mesh } from '../scene/geometry.ts';

/** Tapered limb segment hanging down from its origin, as `CharacterRig` expects. */
export function limb(
  top: number,
  bottom: number,
  length: number,
  material: THREE.Material,
  name: string,
): THREE.Object3D {
  const group = new THREE.Group();
  group.add(mesh(cyl(top, bottom, length + 0.03, 7), material, [0, -length / 2, 0], [0, 0, 0], name));
  return group;
}
