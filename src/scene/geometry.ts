import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type Deform = (v: THREE.Vector3) => void;

const materials = new Map<string, THREE.Material>();
/** Flat-shaded matte material, shared by colour. */
export function flat(
  color: string,
  opts: THREE.MeshLambertMaterialParameters = {},
): THREE.MeshLambertMaterial {
  const key = `${color}|${JSON.stringify(opts, (_k, v) => (v instanceof THREE.Texture ? v.uuid : v))}`;
  let m = materials.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color, flatShading: true, ...opts });
    materials.set(key, m);
  }
  return m as THREE.MeshLambertMaterial;
}

export function mesh(
  geo: THREE.BufferGeometry,
  material: THREE.Material,
  pos: [number, number, number] = [0, 0, 0],
  rot: [number, number, number] = [0, 0, 0],
  name = '',
): THREE.Mesh {
  const m = new THREE.Mesh(geo, material);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.castShadow = m.receiveShadow = true;
  m.name = name;
  return m;
}

/** Box with a single chamfer on every edge, optionally pushed around by `deform`. */
export function block(w: number, h: number, d: number, bevel: number, deform?: Deform): THREE.BufferGeometry {
  const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(bevel, w / 2.01, h / 2.01, d / 2.01));
  return deform ? warp(g, deform) : g;
}
export function warp(g: THREE.BufferGeometry, deform: Deform): THREE.BufferGeometry {
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    deform(v);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
export const cyl = (rt: number, rb: number, h: number, seg = 10) =>
  new THREE.CylinderGeometry(rt, rb, h, seg);
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

/** Small code-drawn texture with hard pixels. */
export function pixelTexture(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D) => void,
  repeat: [number, number] = [1, 1],
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  return t;
}
