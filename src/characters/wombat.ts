import * as THREE from 'three';
import { lerp } from '../animation/math.ts';
import { block, box, flat, mesh } from '../scene/geometry.ts';
import type { CharacterAsset } from '../schema/assets.ts';
import { limb } from './parts.ts';
import { CharacterRig, StripMouth } from './rig.ts';

/** Wally: pear-shaped body, wide-cheeked head, big wedge snout, office collar and tie. */
export function buildWombat(asset: CharacterAsset): CharacterRig {
  const c = asset.palette;
  const fur = flat(c.fur);
  const dark = flat(c.furDark);
  const light = flat(c.furLight);
  const paw = flat(c.paw);
  const torso = new THREE.Group();
  const head = new THREE.Group();

  // Body, origin at the hips (y = 0.2 above the floor).
  torso.add(
    mesh(
      block(0.88, 0.6, 0.62, 0.2, (v) => {
        const k = (v.y + 0.3) / 0.6;
        v.x *= lerp(1.04, 0.8, k);
        v.z *= lerp(1.06, 0.82, k);
        if (v.z > 0) v.z += 0.05 * Math.sin(Math.PI * k);
      }),
      fur,
      [0, 0.24, 0],
      [0, 0, 0],
      'body',
    ),
  );
  torso.add(
    mesh(
      block(0.5, 0.46, 0.14, 0.09, (v) => {
        const k = (v.y + 0.23) / 0.46;
        v.x *= lerp(1, 0.78, k);
        if (v.z > 0) v.z += 0.03 * Math.sin(Math.PI * k);
        v.z -= 0.05 * k;
      }),
      light,
      [0, 0.2, 0.285],
      [0, 0, 0],
      'belly',
    ),
  );
  torso.add(mesh(block(0.14, 0.12, 0.12, 0.05), dark, [0, 0.12, -0.3], [0, 0, 0], 'tail'));
  // Collar, tie, ID badge.
  for (const s of [1, -1])
    torso.add(
      mesh(
        block(0.2, 0.075, 0.07, 0.02),
        flat(c.collar),
        [0.095 * s, 0.477, 0.24],
        [0.25, 0.15 * s, -0.42 * s],
        'collar',
      ),
    );
  torso.add(mesh(block(0.52, 0.07, 0.46, 0.03), flat(c.collar), [0, 0.52, 0.0], [0, 0, 0], 'collarBand'));
  const tie = new THREE.Group();
  tie.position.set(0, 0.46, 0.285);
  tie.rotation.x = -0.12;
  tie.add(mesh(block(0.085, 0.075, 0.05, 0.015), flat(c.tie), [0, 0, 0.01], [0, 0, 0], 'knot'));
  tie.add(
    mesh(
      block(0.13, 0.25, 0.03, 0.012, (v) => {
        v.x *= lerp(1, 0.5, (v.y + 0.125) / 0.25);
        if (v.y < -0.1) v.y -= 0.05 * (1 - Math.abs(v.x) / 0.07);
      }),
      flat(c.tie),
      [0, -0.155, 0.025],
      [0, 0, 0],
      'tie',
    ),
  );
  torso.add(tie);
  torso.add(mesh(box(0.1, 0.13, 0.015), flat(c.badge), [0.215, 0.27, 0.352], [-0.1, 0.28, 0], 'badge'));
  torso.add(
    mesh(box(0.05, 0.05, 0.016), flat(c.accent), [0.212, 0.285, 0.356], [-0.1, 0.28, 0], 'badgePhoto'),
  );

  // Head, pivot at the neck.
  head.position.set(0, 0.5, 0.03);
  torso.add(head);
  head.add(
    mesh(
      block(0.98, 0.54, 0.6, 0.19, (v) => {
        const k = (v.y + 0.27) / 0.54;
        v.x *= lerp(1.03, 0.84, k * k);
        v.z *= lerp(1, 0.86, k);
      }),
      fur,
      [0, 0.29, 0],
      [0, 0, 0],
      'skull',
    ),
  );
  // Cheek ruffs widen the silhouette below the eyes.
  for (const s of [1, -1])
    head.add(
      mesh(block(0.16, 0.26, 0.3, 0.07), light, [0.45 * s, 0.17, 0.06], [0, 0.1 * s, 0.22 * s], 'cheek'),
    );
  // Snout: wedge that slopes from between the eyes to a blunt muzzle.
  head.add(
    mesh(
      block(0.56, 0.25, 0.32, 0.075, (v) => {
        const f = (v.z + 0.16) / 0.32;
        v.x *= lerp(1.06, 0.86, f);
        if (v.y > 0) v.y *= lerp(1.2, 0.78, f);
      }),
      light,
      [0, 0.235, 0.35],
      [0, 0, 0],
      'snout',
    ),
  );
  head.add(
    mesh(
      block(0.33, 0.125, 0.13, 0.045, (v) => {
        v.x *= lerp(0.7, 1, (v.y + 0.0625) / 0.125);
      }),
      flat(c.nose),
      [0, 0.308, 0.48],
      [-0.12, 0, 0],
      'nose',
    ),
  );
  for (const s of [1, -1])
    head.add(
      mesh(box(0.05, 0.03, 0.02), flat('#120b09'), [0.078 * s, 0.295, 0.543], [0, 0, 0.25 * s], 'nostril'),
    );
  const jaw = new THREE.Group();
  jaw.add(
    mesh(
      block(0.45, 0.09, 0.28, 0.035, (v) => {
        const f = (v.z + 0.14) / 0.28;
        v.x *= lerp(1.05, 0.9, f);
      }),
      light,
      [0, 0, 0],
      [0, 0, 0],
      'jaw',
    ),
  );
  head.add(jaw);
  const mouth = new StripMouth(0.2, 0.15, c);
  mouth.group.position.set(0, 0.128, 0.514);
  head.add(mouth.group);
  // The dark block behind the lips keeps the open mouth solid from the side.
  const throat = mesh(
    box(0.36, 1, 0.2),
    new THREE.MeshBasicMaterial({ color: c.mouth }),
    [0, 0, 0.37],
    [0, 0, 0],
    'throat',
  );
  head.add(throat);

  const ears = ([1, -1] as const).map((s) => {
    const e = new THREE.Group();
    e.position.set(0.37 * s, 0.46, -0.05);
    e.add(
      mesh(
        block(0.2, 0.19, 0.1, 0.06, (v) => {
          v.x *= lerp(1.05, 0.8, (v.y + 0.095) / 0.19);
        }),
        fur,
        [0, 0.07, 0],
        [0, 0, 0],
        'ear',
      ),
    );
    e.add(
      mesh(
        block(0.11, 0.11, 0.04, 0.018, (v) => {
          v.x *= lerp(1.05, 0.75, (v.y + 0.055) / 0.11);
        }),
        flat(c.ear),
        [0, 0.065, 0.042],
        [0, 0, 0],
        'earInner',
      ),
    );
    head.add(e);
    return e;
  });
  // Scruffy fringe.
  for (const [x, h, r] of [
    [-0.08, 0.1, 0.4],
    [0.0, 0.14, 0.08],
    [0.08, 0.1, -0.35],
  ])
    head.add(
      mesh(new THREE.ConeGeometry(0.055, h, 5), dark, [x, 0.565 + h * 0.2, 0.05], [0.25, 0, r], 'tuft'),
    );

  return new CharacterRig(asset, {
    torso,
    head,
    shoulder: { x: 0.365, y: 0.4, z: 0.04 },
    hipHeight: 0.2,
    legLength: 0.16,
    arm: (s) => ({
      upper: limb(0.085, 0.075, 0.2, fur, 'upperArm'),
      fore: limb(0.075, 0.068, 0.2, fur, 'foreArm'),
      paw: (() => {
        const g = new THREE.Group();
        g.add(
          mesh(block(0.16, 0.15, 0.15, 0.055), paw, [0, -0.03, 0.01], [0, 0, 0], s > 0 ? 'pawL' : 'pawR'),
        );
        return g;
      })(),
    }),
    leg: () => limb(0.12, 0.11, 0.16, dark, 'leg'),
    foot: () => {
      const g = new THREE.Group();
      g.add(mesh(block(0.23, 0.12, 0.32, 0.05), paw, [0, 0.06, 0.05], [0, 0, 0], 'foot'));
      for (const x of [-0.065, 0, 0.065])
        g.add(mesh(block(0.045, 0.045, 0.06, 0.015), flat(c.furLight), [x, 0.035, 0.21], [0, 0, 0], 'claw'));
      return g;
    },
    eyes: { x: 0.205, y: 0.415, z: 0.225, r: 0.112, pupil: 0.62, toe: 0.12 },
    brow: {
      x: 0.205,
      y: 0.522,
      z: 0.285,
      mesh: () => mesh(block(0.2, 0.052, 0.09, 0.018), flat(c.brow), [0, 0, 0], [0, 0, 0], 'brow'),
    },
    browTravel: 0.028,
    mouth: (m, smile) => {
      const drop = mouth.apply(m, smile);
      jaw.position.set(0, 0.078 - drop, 0.352 - drop * 0.15);
      jaw.rotation.x = drop * 0.5;
      const top = 0.15;
      const bottom = 0.09 - drop;
      throat.visible = drop > 0.01;
      throat.scale.x = 0.55 + 0.5 * m.width;
      throat.scale.y = Math.max(0.01, top - bottom);
      throat.position.y = (top + bottom) / 2;
    },
    extras: (p) =>
      ears.forEach((e, i) => {
        e.rotation.set(-p.ear * 0.18, 0, (i === 0 ? -1 : 1) * (0.52 - p.ear * 0.3));
      }),
    headBox: new THREE.Box3(new THREE.Vector3(-0.42, 0.0, 0.0), new THREE.Vector3(0.42, 0.62, 0.45)),
  });
}
