import * as THREE from 'three';
import type { Lighting } from '../schema/assets.ts';

/** Sky light, one shadow-casting sun, and a soft fill from the opposite side. */
export function buildLights(l: Lighting): THREE.Group {
  const sun = new THREE.DirectionalLight(l.sun, l.sunIntensity);
  sun.position.set(...l.sunPos);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -3.4, right: 3.4, top: 3, bottom: -3, near: 0.5, far: 14 });
  const fill = new THREE.DirectionalLight(l.fill, l.fillIntensity);
  fill.position.set(-l.sunPos[0], 1.6, 3);
  return new THREE.Group().add(new THREE.HemisphereLight(l.sky, l.ground, l.ambient), sun, sun.target, fill);
}
