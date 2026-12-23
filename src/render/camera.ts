import type * as THREE from 'three';
import type { CameraState } from '../scene/world.ts';

/** Point the camera for one frame. `width` and `height` give the shape of the picture. */
export function aimCamera(
  camera: THREE.PerspectiveCamera,
  { pos, look, fov, shiftY }: CameraState,
  width: number,
  height: number,
): void {
  camera.fov = fov;
  camera.position.set(...pos);
  camera.lookAt(...look);
  // This also sets the camera's aspect ratio, so it needs the real frame size.
  camera.setViewOffset(width, height, 0, shiftY * height, width, height);
  camera.updateMatrixWorld(true);
}
