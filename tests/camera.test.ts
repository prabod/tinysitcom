import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { aimCamera } from '../src/render/camera.ts';

describe('camera', () => {
  it.each([
    [1080, 1920],
    [540, 960],
    [1920, 1080],
  ])('draws a square as a square at %i x %i', (width, height) => {
    const camera = new PerspectiveCamera();
    aimCamera(camera, { pos: [0, 1, 5], look: [0, 1, 0], fov: 30, shiftY: 0.1 }, width, height);
    const pixels = (x: number, y: number) => {
      const p = new Vector3(x, y, 0).project(camera);
      return [(p.x * width) / 2, (p.y * height) / 2];
    };
    const [left, bottom] = pixels(-0.5, 0.5);
    const [right, top] = pixels(0.5, 1.5);
    expect(right - left).toBeCloseTo(top - bottom, 3);
  });
});
