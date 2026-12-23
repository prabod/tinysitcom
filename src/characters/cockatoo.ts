import * as THREE from 'three';
import { clamp, lerp } from '../animation/math.ts';
import { block, box, cyl, flat, mesh } from '../scene/geometry.ts';
import type { CharacterAsset } from '../schema/assets.ts';
import { limb } from './parts.ts';
import { CharacterRig } from './rig.ts';

/** Pip: upright pale-blue cockatoo, apricot crest, heavy hooked beak, permanently unimpressed. */
export function buildCockatoo(asset: CharacterAsset): CharacterRig {
  const c = asset.palette;
  const fur = flat(c.fur);
  const dark = flat(c.furDark);
  const light = flat(c.furLight);
  const beakMat = flat(c.nose);
  const crestMat = flat(c.accent);
  const torso = new THREE.Group();
  const head = new THREE.Group();
  torso.add(
    mesh(
      block(0.46, 0.48, 0.4, 0.16, (v) => {
        const k = (v.y + 0.24) / 0.48;
        v.x *= lerp(0.92, 0.8, k) + 0.16 * Math.sin(Math.PI * k);
        v.z *= lerp(0.9, 0.82, k);
        if (v.z > 0) v.z += 0.04 * Math.sin(Math.PI * k);
      }),
      fur,
      [0, 0.2, 0],
      [0, 0, 0],
      'body',
    ),
  );
  torso.add(
    mesh(
      block(0.27, 0.36, 0.1, 0.07, (v) => {
        const k = (v.y + 0.18) / 0.36;
        if (v.z > 0) v.z += 0.03 * Math.sin(Math.PI * k);
      }),
      light,
      [0, 0.17, 0.185],
      [0, 0, 0],
      'belly',
    ),
  );
  const tail = new THREE.Group();
  tail.position.set(0, 0.03, -0.15);
  for (const [x, l, r] of [
    [-0.05, 0.26, 0.12],
    [0.05, 0.26, -0.12],
    [0, 0.32, 0],
  ])
    tail.add(
      mesh(
        block(0.09, l, 0.03, 0.012),
        x === 0 ? fur : dark,
        [x, -l * 0.3, -l * 0.36],
        [0.95, 0, r],
        'tailFeather',
      ),
    );
  torso.add(tail);
  // Lanyard, same office as Wally.
  for (const s of [1, -1])
    torso.add(
      mesh(box(0.022, 0.24, 0.012), flat(c.collar), [0.05 * s, 0.31, 0.225], [-0.1, 0, 0.3 * s], 'lanyard'),
    );
  torso.add(mesh(box(0.09, 0.11, 0.014), flat(c.badge), [0, 0.155, 0.276], [0.02, 0, 0], 'badge'));
  torso.add(mesh(box(0.045, 0.045, 0.015), flat(c.furDark), [0, 0.168, 0.278], [0.02, 0, 0], 'badgePhoto'));

  head.position.set(0, 0.41, 0.01);
  torso.add(head);
  head.add(
    mesh(
      block(0.46, 0.37, 0.38, 0.14, (v) => {
        const k = (v.y + 0.185) / 0.37;
        v.x *= lerp(0.94, 0.9, k);
      }),
      fur,
      [0, 0.18, 0.01],
      [0, 0, 0],
      'skull',
    ),
  );
  for (const s of [1, -1])
    head.add(
      mesh(
        block(0.09, 0.1, 0.05, 0.025),
        flat('#f3b7a2'),
        [0.17 * s, 0.085, 0.16],
        [0, 0.5 * s, 0],
        'cheekPatch',
      ),
    );
  // Beak: broad hooked upper mandible; lower mandible hinges with speech.
  const upper = mesh(
    block(0.19, 0.16, 0.17, 0.05, (v) => {
      const f = (v.z + 0.085) / 0.17;
      const k = (v.y + 0.08) / 0.16;
      v.x *= lerp(1, 0.75, f) * lerp(0.42, 1, k);
      if (v.y < 0) {
        v.y -= 0.045 * f * f;
        v.z -= 0.02 * f;
      }
      if (v.y > 0) v.y *= lerp(1, 0.5, f);
    }),
    beakMat,
    [0, 0.15, 0.235],
    [0, 0, 0],
    'beakUpper',
  );
  head.add(upper);
  const lower = new THREE.Group();
  lower.position.set(0, 0.065, 0.15);
  lower.add(
    mesh(
      block(0.16, 0.055, 0.14, 0.02, (v) => {
        v.x *= lerp(1, 0.8, (v.z + 0.07) / 0.14);
      }),
      flat('#525c6b'),
      [0, -0.012, 0.055],
      [0, 0, 0],
      'beakLower',
    ),
  );
  lower.add(mesh(block(0.09, 0.03, 0.1, 0.01), flat(c.tongue), [0, 0.022, 0.05], [0, 0, 0], 'tongue'));
  head.add(lower);
  const crest = new THREE.Group();
  crest.position.set(0, 0.33, 0.03);
  head.add(crest);
  const plumes = [0, 1, 2, 3].map((i) => {
    const g = new THREE.Group();
    const l = 0.3 - i * 0.035;
    g.add(
      mesh(
        block(0.11, l, 0.05, 0.02, (v) => {
          const k = (v.y + l / 2) / l;
          v.x *= lerp(0.7, 0.9, k) * (k > 0.8 ? 0.6 : 1);
          v.z -= k * k * 0.05;
        }),
        i % 2 ? flat('#ffc97c') : crestMat,
        [0, l / 2, 0],
        [0, 0, 0],
        'plume',
      ),
    );
    g.position.z = -i * 0.05;
    g.rotation.z = [0.0, 0.3, -0.3, 0.05][i];
    crest.add(g);
    return g;
  });

  const wing = (len: number, w: number, m: THREE.Material, name: string) => {
    const g = new THREE.Group();
    g.add(mesh(block(0.07, len + 0.05, w, 0.028), m, [0, -len / 2, 0], [0, 0, 0], name));
    return g;
  };
  return new CharacterRig(asset, {
    torso,
    head,
    shoulder: { x: 0.205, y: 0.33, z: 0 },
    hipHeight: 0.16,
    legLength: 0.12,
    arm: (s) => ({
      upper: wing(0.16, 0.19, dark, 'wingUpper'),
      fore: wing(0.16, 0.16, fur, 'wingFore'),
      paw: (() => {
        const g = new THREE.Group();
        g.add(
          mesh(
            block(0.06, 0.1, 0.12, 0.025),
            light,
            [0, -0.02, 0],
            [0, 0, 0],
            s > 0 ? 'wingTipL' : 'wingTipR',
          ),
        );
        return g;
      })(),
    }),
    leg: () => limb(0.045, 0.032, 0.12, flat(c.paw), 'leg'),
    foot: () => {
      const g = new THREE.Group();
      for (const r of [-0.4, 0, 0.4])
        g.add(
          mesh(
            block(0.035, 0.035, 0.14, 0.012),
            flat(c.paw),
            [Math.sin(r) * 0.05, 0.018, 0.045],
            [0, r, 0],
            'toe',
          ),
        );
      g.add(mesh(cyl(0.03, 0.04, 0.05, 6), flat(c.paw), [0, 0.04, -0.01], [0, 0, 0], 'ankle'));
      return g;
    },
    eyes: { x: 0.14, y: 0.225, z: 0.14, r: 0.078, pupil: 0.6, toe: 0.22 },
    brow: {
      x: 0.14,
      y: 0.32,
      z: 0.185,
      mesh: () => mesh(block(0.12, 0.03, 0.045, 0.01), dark, [0, 0, 0], [0, 0, 0], 'brow'),
    },
    browTravel: 0.03,
    // A beak has no lips: visemes become hinge angle plus a slight narrowing on rounded sounds.
    mouth: (m) => {
      lower.rotation.x = 0.04 + clamp(m.open + 0.1 * m.teeth) * 0.78;
      lower.scale.x = lerp(1, 0.8, m.round);
      upper.rotation.x = -m.open * 0.09;
    },
    extras: (p) => {
      plumes.forEach((g, i) => {
        g.rotation.x = lerp(-1.15, -0.1, clamp(p.crest)) - i * lerp(0.1, 0.42, clamp(p.crest));
      });
      tail.rotation.z = p.tail;
    },
    headBox: new THREE.Box3(new THREE.Vector3(-0.21, -0.02, -0.1), new THREE.Vector3(0.21, 0.42, 0.3)),
  });
}
