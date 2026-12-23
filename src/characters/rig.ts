import * as THREE from 'three';
import { clamp, lerp } from '../animation/math.ts';
import type { HandPose, Pose } from '../animation/types.ts';
import type { MouthShape } from '../animation/visemes.ts';
import { flat, mesh } from '../scene/geometry.ts';
import type { CharacterAsset } from '../schema/assets.ts';

const DOWN = new THREE.Vector3(0, -1, 0);

export interface EyeSpec {
  x: number;
  y: number;
  z: number;
  r: number;
  pupil: number;
  toe: number;
}

/** Eyeball, rotating pupil and two hinged lids. Everything shares one centre, so parts cannot intersect. */
export class Eye {
  readonly group = new THREE.Group();
  readonly #gaze = new THREE.Group();
  readonly #iris = new THREE.Group();
  readonly #upper = new THREE.Group();
  readonly #lower = new THREE.Group();
  readonly #side: number;
  constructor(spec: EyeSpec, side: 1 | -1, palette: Record<string, string>) {
    const { r } = spec;
    this.#side = side;
    this.group.position.set(spec.x * side, spec.y, spec.z);
    this.group.rotation.y = spec.toe * side;
    const cap = (radius: number, theta: number, seg = 12) =>
      new THREE.SphereGeometry(radius, seg, 4, 0, Math.PI * 2, 0, theta).rotateX(Math.PI / 2);
    const white = mesh(
      new THREE.SphereGeometry(r, 14, 10),
      new THREE.MeshLambertMaterial({ color: palette.eye, emissive: palette.eye, emissiveIntensity: 0.22 }),
    );
    white.castShadow = false;
    const pupil = mesh(cap(r * 1.045, spec.pupil, 14), new THREE.MeshBasicMaterial({ color: palette.pupil }));
    const glint = mesh(
      cap(r * 1.065, spec.pupil * 0.32, 6),
      new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    );
    glint.rotation.set(-spec.pupil * 0.5, spec.pupil * 0.45, 0);
    pupil.castShadow = glint.castShadow = false;
    this.#iris.add(pupil, glint);
    this.#gaze.add(this.#iris);
    const shell = (sign: 1 | -1) => {
      const m = mesh(
        new THREE.SphereGeometry(r * 1.15, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2),
        flat(palette.furDark, { side: THREE.DoubleSide }),
      );
      if (sign < 0) m.rotation.x = Math.PI;
      m.castShadow = false;
      return m;
    };
    this.#upper.add(shell(1));
    this.#lower.add(shell(-1));
    this.group.add(white, this.#gaze, this.#upper, this.#lower);
  }
  apply(yaw: number, pitch: number, lid: number, squint: number, tilt: number, pupil: number) {
    this.#gaze.rotation.set(pitch, yaw - this.group.rotation.y, 0, 'YXZ');
    this.#iris.scale.set(pupil, pupil, 1);
    // Lid 0 = open (edge 62 degrees up), 1 = shut (edge just under centre).
    const l = clamp(lid, -0.2, 1);
    this.#upper.rotation.set(lerp(-1.08, 0.12, l), 0, -tilt * this.#side, 'ZXY');
    this.#lower.rotation.set(lerp(1.15, 0.45, clamp(squint)) - 0.18 * clamp((l - 0.6) / 0.4), 0, 0);
  }
}

/** Mouth made of three strips (cavity, teeth, tongue) rebuilt from the viseme parameters each frame. */
export class StripMouth {
  readonly group = new THREE.Group();
  readonly #cavity: THREE.Mesh;
  readonly #teeth: THREE.Mesh;
  readonly #tongue: THREE.Mesh;
  static readonly COLS = 12;
  readonly #halfWidth: number;
  readonly #maxOpen: number;
  constructor(halfWidth: number, maxOpen: number, palette: Record<string, string>) {
    this.#halfWidth = halfWidth;
    this.#maxOpen = maxOpen;
    const strip = (color: string, z: number) => {
      const n = StripMouth.COLS + 1;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
      const idx: number[] = [];
      for (let i = 0; i < StripMouth.COLS; i++)
        idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
      m.position.z = z;
      m.frustumCulled = false;
      this.group.add(m);
      return m;
    };
    this.#cavity = strip(palette.mouth, 0);
    this.#tongue = strip(palette.tongue, 0.003);
    this.#teeth = strip(palette.teeth, 0.006);
  }
  /** Returns how far the lower lip dropped, so the jaw can follow. */
  apply(m: MouthShape, smile: number): number {
    const hw = this.#halfWidth * m.width;
    const gap = this.#maxOpen * m.open;
    const line = 0.014;
    const calm = 1 - clamp(m.open * 4) * 0.85;
    const power = lerp(4.5, 2, m.round);
    const upper: number[] = [];
    const lower: number[] = [];
    const xs: number[] = [];
    for (let i = 0; i <= StripMouth.COLS; i++) {
      const u = -Math.cos((Math.PI * i) / StripMouth.COLS);
      const edge = Math.max(0, 1 - Math.abs(u) ** power) ** (1 / 2);
      const base = smile * 0.055 * calm * (u * u - 0.35);
      xs.push(u * hw);
      upper.push(base + line * 0.5 * Math.max(0.25, edge));
      lower.push(base - line * 0.5 * Math.max(0.25, edge) - gap * edge);
    }
    const write = (
      mesh: THREE.Mesh,
      a: (i: number) => number,
      b: (i: number) => number,
      inset: number,
      visible: boolean,
    ) => {
      mesh.visible = visible;
      if (!visible) return;
      const p = mesh.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i <= StripMouth.COLS; i++) {
        p.setXYZ(i * 2, xs[i] * inset, a(i), 0);
        p.setXYZ(i * 2 + 1, xs[i] * inset, b(i), 0);
      }
      p.needsUpdate = true;
    };
    write(
      this.#cavity,
      (i) => upper[i],
      (i) => lower[i],
      1,
      true,
    );
    const height = (i: number) => upper[i] - lower[i];
    const margin = 0.004;
    const teeth = lerp(0, 0.045, clamp(m.teeth * 2.5)) + 0.03 * m.teeth;
    write(
      this.#teeth,
      (i) => upper[i] - margin,
      (i) => upper[i] - Math.max(margin, Math.min(margin + teeth, height(i) - margin)),
      0.93,
      m.teeth > 0.08 && gap > 0.012,
    );
    write(
      this.#tongue,
      (i) => lower[i] + Math.max(margin, Math.min(height(i) * 0.42 * m.tongue, height(i) - margin)),
      (i) => lower[i] + margin,
      0.74,
      m.tongue > 0.1 && gap > 0.04,
    );
    return gap;
  }
}

export interface RigParts {
  /** Group at the hips; carries torso, head and arms. */
  torso: THREE.Group;
  head: THREE.Group;
  shoulder: { x: number; y: number; z: number };
  arm(side: 1 | -1): { upper: THREE.Object3D; fore: THREE.Object3D; paw: THREE.Object3D };
  foot(side: 1 | -1): THREE.Object3D;
  leg(side: 1 | -1): THREE.Object3D;
  hipHeight: number;
  legLength: number;
  eyes: EyeSpec;
  brow?: { y: number; z: number; x: number; mesh(side: 1 | -1): THREE.Object3D };
  browTravel: number;
  mouth(shape: MouthShape, smile: number): void;
  extras(pose: Pose): void;
  headBox: THREE.Box3;
}

export class CharacterRig {
  readonly root = new THREE.Group();
  readonly asset: CharacterAsset;
  readonly #p: RigParts;
  readonly #arms: Record<
    'handL' | 'handR',
    { upper: THREE.Object3D; fore: THREE.Object3D; paw: THREE.Object3D; side: 1 | -1 }
  >;
  readonly #feet: { foot: THREE.Object3D; leg: THREE.Object3D; side: 1 | -1 }[];
  readonly #eyes: Eye[];
  readonly #brows: THREE.Object3D[] = [];
  readonly #headRest: THREE.Vector3;

  constructor(asset: CharacterAsset, parts: RigParts) {
    this.asset = asset;
    this.#p = parts;
    this.root.name = asset.id;
    this.root.add(parts.torso);
    this.#headRest = parts.head.position.clone();
    const arm = (side: 1 | -1) => {
      const a = parts.arm(side);
      parts.torso.add(a.upper, a.fore, a.paw);
      return { ...a, side };
    };
    this.#arms = { handL: arm(1), handR: arm(-1) };
    this.#feet = ([1, -1] as const).map((side) => {
      const f = { foot: parts.foot(side), leg: parts.leg(side), side };
      this.root.add(f.foot, f.leg);
      return f;
    });
    this.#eyes = ([1, -1] as const).map((side) => {
      const e = new Eye(parts.eyes, side, asset.palette);
      parts.head.add(e.group);
      return e;
    });
    if (parts.brow)
      for (const side of [1, -1] as const) {
        const b = new THREE.Group();
        b.add(parts.brow.mesh(side));
        b.position.set(parts.brow.x * side, parts.brow.y, parts.brow.z);
        parts.head.add(b);
        this.#brows.push(b);
      }
  }

  /** Stable fingerprint of the built mesh, used to prove both episodes use the same character. */
  fingerprint(): { meshes: number; vertices: number; names: string } {
    let meshes = 0;
    let vertices = 0;
    const names: string[] = [];
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        meshes++;
        vertices += o.geometry.attributes.position.count;
        if (o.name) names.push(o.name);
      }
    });
    return { meshes, vertices, names: names.sort().join(',') };
  }

  apply(p: Pose) {
    const { torso, head } = this.#p;
    // The root carries only position and yaw. Feet are world-planted, so they are converted back into root space.
    this.root.position.set(...p.pos);
    this.root.rotation.y = p.yaw;
    this.root.updateMatrixWorld(true);
    torso.position.set(0, this.#p.hipHeight + p.bob - p.hipDrop, 0);
    torso.rotation.set(p.lean, p.twist, p.sway, 'YXZ');
    torso.scale.set(1 - p.squash * 0.5, 1 + p.squash, 1 - p.squash * 0.5);
    head.position.copy(this.#headRest);
    head.position.z += p.headForward;
    head.rotation.set(p.headPitch - p.lean * 0.5, p.headYaw - p.twist * 0.6, p.headRoll, 'YXZ');
    torso.updateMatrixWorld(true);

    for (const f of this.#feet) {
      const s = f.side === 1 ? p.footL : p.footR;
      const local = this.root.worldToLocal(new THREE.Vector3(...s.pos));
      local.z += p.feetForward;
      f.foot.position.copy(local);
      f.foot.rotation.y = s.yaw - p.yaw;
      f.foot.rotation.x = s.planted ? 0 : Math.min(0.5, (s.pos[1] - p.pos[1]) * 3.5);
      const hip = this.root.worldToLocal(
        torso.localToWorld(new THREE.Vector3(this.asset.dims.hip * f.side, 0.02, 0)),
      );
      this.#bone(f.leg, hip, local.clone().add(new THREE.Vector3(0, 0.05, -0.02)), this.#p.legLength);
    }
    this.#arm('handL', p.handL);
    this.#arm('handR', p.handR);

    this.#eyes.forEach((e) =>
      e.apply(p.eyeYaw, p.eyePitch, p.face.lid, p.face.squint, p.face.lidTilt, p.face.pupil),
    );
    this.#brows.forEach((b, i) => {
      b.position.y = this.#p.brow!.y + (i === 0 ? p.face.browL : p.face.browR) * this.#p.browTravel;
      b.rotation.z = (i === 0 ? 1 : -1) * p.face.browAngle;
    });
    this.#p.mouth(p.mouth, p.face.smile);
    this.#p.extras(p);
    this.root.updateMatrixWorld(true);
  }

  #bone(o: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, length: number) {
    const d = to.clone().sub(from);
    const n = d.length();
    o.position.copy(from);
    o.scale.set(1, n / length, 1);
    if (n > 1e-5) o.quaternion.setFromUnitVectors(DOWN, d.divideScalar(n));
  }

  #arm(hand: 'handL' | 'handR', h: HandPose) {
    const a = this.#arms[hand];
    const L = this.asset.dims.armLength;
    const { x, y, z } = this.#p.shoulder;
    const s = new THREE.Vector3(x * a.side, y, z);
    const goal = new THREE.Vector3((x + h.local[0] * L) * a.side, y + h.local[1] * L, z + h.local[2] * L);
    if (h.reach > 0) goal.lerp(this.#p.torso.worldToLocal(new THREE.Vector3(...h.target)), h.reach);
    // Two-bone solve. A reach slightly beyond the arm stretches it, cartoon style, up to 45%.
    const dir = goal.clone().sub(s);
    let dist = Math.max(1e-3, dir.length());
    dir.divideScalar(dist);
    dist = Math.min(dist, L * 1.45);
    goal.copy(s).addScaledVector(dir, dist);
    const half = Math.max(L / 2, (dist / 2) * 1.002);
    const bend = Math.sqrt(Math.max(0, half * half - (dist / 2) ** 2));
    const pole = new THREE.Vector3(a.side * 0.75, -0.55, -0.5);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const elbow = s
      .clone()
      .addScaledVector(dir, dist / 2)
      .addScaledVector(pole, bend);
    this.#bone(a.upper, s, elbow, L / 2);
    this.#bone(a.fore, elbow, goal, L / 2);
    a.paw.position.copy(goal);
    a.paw.quaternion.copy(a.fore.quaternion);
  }

  handWorld(hand: 'handL' | 'handR'): THREE.Vector3 {
    return this.#arms[hand].paw.getWorldPosition(new THREE.Vector3());
  }

  /** Corners of the face volume in world space, for framing and caption checks. */
  faceCorners(): THREE.Vector3[] {
    const { min, max } = this.#p.headBox;
    const out: THREE.Vector3[] = [];
    for (const x of [min.x, max.x])
      for (const y of [min.y, max.y])
        for (const z of [min.z, max.z]) out.push(this.#p.head.localToWorld(new THREE.Vector3(x, y, z)));
    return out;
  }
}
