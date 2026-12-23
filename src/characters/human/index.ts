import * as THREE from 'three';
import { lerp } from '../../animation/math.ts';
import { block, box, flat, mesh } from '../../scene/geometry.ts';
import type { CharacterAsset } from '../../schema/assets.ts';
import { limb } from '../parts.ts';
import { CharacterRig, StripMouth } from '../rig.ts';
import { TOPS } from './clothes.ts';
import { addFacialHair } from './facial-hair.ts';
import { HAIR } from './hair.ts';
import type { HumanKit } from './kit.ts';

/** Stylised person: big head, short legs. Hair, facial hair and clothes come from `asset.look`; colours from the palette. */
export function buildHuman(asset: CharacterAsset): CharacterRig {
  const c = asset.palette;
  const look = asset.look;
  if (!look) throw new Error(`Character "${asset.id}" needs a look`);
  const w = look.build;
  const T = look.torso;
  const neckY = 0.04 + T;
  const FRONT = 0.15;
  const torso = new THREE.Group();
  const head = new THREE.Group();
  const jaw = new THREE.Group();
  const materials = {
    skin: flat(c.fur),
    shade: flat(c.skinShade),
    hair: flat(c.hair),
    hairLight: flat(c.hairLight),
    fade: flat(c.fade),
    top: flat(c.top),
    trim: flat(c.topDark),
    pants: flat(c.pants),
    under: flat(c.under),
  };
  const { skin, shade, top, trim, pants } = materials;
  const add: HumanKit['add'] = (group, ...part) => {
    group.add(mesh(...part));
  };
  const kit: HumanKit = {
    look,
    palette: c,
    materials,
    torso,
    head,
    jaw,
    width: w,
    torsoHeight: T,
    neckY,
    front: FRONT,
    add,
  };

  // Torso.
  add(torso, block(0.35 * w, 0.17, 0.25, 0.05), pants, [0, 0.0, 0], [0, 0, 0], 'pelvis');
  add(
    torso,
    block(0.5 * w, T, 0.3, 0.075, (v) => {
      const k = v.y / T + 0.5;
      v.x *= lerp(0.86, 1, Math.min(1, k * 1.5)) * (k > 0.9 ? 0.84 : 1);
    }),
    top,
    [0, 0.04 + T / 2, 0],
    [0, 0, 0],
    'body',
  );
  add(torso, block(0.17, 0.14, 0.17, 0.04), shade, [0, neckY + 0.03, 0], [0, 0, 0], 'neck');
  TOPS[look.top](kit);
  add(
    torso,
    block(0.44 * w, 0.055, 0.305, 0.02),
    look.top === 'overshirt' ? top : trim,
    [0, 0.055, 0],
    [0, 0, 0],
    'hem',
  );

  // Head.
  const neck = look.neck ?? 0;
  if (neck)
    add(
      torso,
      block(0.165, 0.12, 0.165, 0.04),
      shade,
      [0, neckY + 0.06 + neck / 2, 0],
      [0, 0, 0],
      'neckUpper',
    );
  head.position.set(0, neckY + 0.03 + neck, 0.01);
  torso.add(head);
  head.add(jaw);
  add(
    head,
    block(0.47, 0.45, 0.4, 0.1, (v) => {
      const k = v.y / 0.45 + 0.5;
      v.x *= lerp(look.jaw, 1, Math.min(1, k * 1.7));
      if (v.z < 0) v.z *= lerp(0.8, 1, k);
    }),
    skin,
    [0, 0.24, 0],
    [0, 0, 0],
    'skull',
  );
  for (const s of [1, -1]) {
    add(
      head,
      block(0.06, 0.115 * look.ears, 0.075, 0.022),
      skin,
      [(0.226 + 0.012 * look.ears) * s, 0.215, -0.01],
      [0, -0.35 * s, -0.12 * s],
      'ear',
    );
    add(
      head,
      box(0.012, 0.055 * look.ears, 0.03),
      shade,
      [(0.254 + 0.012 * look.ears) * s, 0.215, 0.006],
      [0, -0.35 * s, -0.12 * s],
      'earInner',
    );
  }
  const nose = look.nose ?? 1;
  add(
    head,
    block(0.08 * nose, 0.095, 0.08, 0.026, (v) => {
      if (v.y > 0) {
        v.x *= 0.66;
        v.z *= 0.6;
      }
    }),
    shade,
    [0, 0.2, 0.212],
    [0, 0, 0],
    'nose',
  );

  addFacialHair(kit);
  HAIR[look.hair](kit);

  const SCALE = 0.52;
  const mouth = new StripMouth(0.2, 0.14, c);
  mouth.group.scale.set(SCALE, SCALE, 1);
  mouth.group.position.set(0, 0.103, 0.2275);
  head.add(mouth.group);
  const lips = look.lips
    ? [
        mesh(
          block(0.105, 0.02, 0.022, 0.008, (v) => {
            if (v.y > 0) v.x *= 0.7;
          }),
          flat(c.lip),
          [0, 0.114, 0.208],
          [0, 0, 0],
          'lipUpper',
        ),
        mesh(
          block(0.1, 0.027, 0.026, 0.01, (v) => {
            if (v.y < 0) v.x *= 0.7;
          }),
          flat(c.lip),
          [0, 0.09, 0.208],
          [0, 0, 0],
          'lipLower',
        ),
      ]
    : [];
  if (lips.length) head.add(...lips);

  return new CharacterRig(asset, {
    torso,
    head,
    shoulder: { x: 0.232 * w, y: neckY - 0.085, z: 0 },
    hipHeight: look.hipHeight,
    legLength: look.hipHeight - 0.03,
    arm: (s) => {
      const fore = limb(0.062, 0.054, asset.dims.armLength / 2, top, 'sleeveFore');
      const paw = new THREE.Group();
      const end = -asset.dims.armLength / 2;
      fore.add(mesh(block(0.115, 0.045, 0.115, 0.018), trim, [0, end + 0.035, 0], [0, 0, 0], 'cuff'));
      if (look.watch && s > 0) {
        fore.add(
          mesh(
            block(0.105, 0.028, 0.105, 0.012),
            flat('#17181b'),
            [0, end + 0.002, 0],
            [0, 0, 0],
            'watchStrap',
          ),
        );
        fore.add(
          mesh(
            block(0.025, 0.05, 0.055, 0.008),
            flat('#cfd4d6'),
            [0.052, end + 0.002, 0.012],
            [0, 0, 0],
            'watchCase',
          ),
        );
        fore.add(
          mesh(box(0.01, 0.034, 0.038), flat('#22262b'), [0.063, end + 0.002, 0.012], [0, 0, 0], 'watchFace'),
        );
      }
      paw.add(
        mesh(block(0.085, 0.115, 0.1, 0.028), skin, [0, -0.04, 0], [0, 0, 0], s > 0 ? 'handL' : 'handR'),
      );
      paw.add(mesh(block(0.034, 0.07, 0.04, 0.012), skin, [-0.02 * s, -0.03, 0.06], [-0.35, 0, 0], 'thumb'));
      const upper = limb(0.07, 0.062, asset.dims.armLength / 2, top, 'sleeveUpper');
      upper.add(mesh(block(0.165, 0.15, 0.17, 0.06), top, [0, -0.015, 0], [0, 0, 0], 'shoulder'));
      return { upper, fore, paw };
    },
    leg: () => limb(0.095 * w, 0.078 * w, look.hipHeight - 0.03, pants, 'leg'),
    foot: () => {
      const g = new THREE.Group();
      g.add(mesh(block(0.135, 0.035, 0.29, 0.014), flat(c.sole), [0, 0.018, 0.045], [0, 0, 0], 'sole'));
      g.add(
        mesh(
          block(0.128, 0.09, 0.275, 0.035, (v) => {
            if (v.y > 0 && v.z > 0) v.y *= 0.45;
          }),
          flat(c.shoe),
          [0, 0.07, 0.04],
          [0, 0, 0],
          'shoe',
        ),
      );
      g.add(mesh(box(0.132, 0.03, 0.05), flat(c.shoeAccent), [0, 0.062, 0.02], [0.35, 0, 0], 'shoePanel'));
      g.add(mesh(block(0.062, 0.022, 0.09, 0.008), flat(c.lace), [0, 0.104, 0.085], [0.3, 0, 0], 'laces'));
      return g;
    },
    eyes: { x: 0.1, y: 0.272, z: 0.15, r: 0.066, pupil: 0.6, toe: 0.1 },
    brow: {
      x: 0.102,
      y: 0.357 + (look.browY ?? 0),
      z: 0.203,
      mesh: () => mesh(block(0.105, look.brow, 0.045, 0.009), flat(c.brow), [0, 0, 0], [0, 0, 0], 'brow'),
    },
    browTravel: 0.022,
    mouth: (m, smile) => {
      const drop = mouth.apply(m, smile) * SCALE;
      jaw.position.y = -drop * 0.5;
      lips.forEach((l, i) => {
        l.scale.x = lerp(0.72, 1.05, m.width);
        if (i === 1) l.position.y = 0.09 - drop;
      });
    },
    extras: () => {},
    headBox: new THREE.Box3(new THREE.Vector3(-0.24, 0.0, 0.0), new THREE.Vector3(0.24, 0.5, 0.22)),
  });
}
