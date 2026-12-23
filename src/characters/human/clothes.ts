/** Collars, pockets and trims. The torso block underneath is the same for every top. */
import { block, box, flat } from '../../scene/geometry.ts';
import type { HumanLook } from '../../schema/assets.ts';
import type { HumanKit } from './kit.ts';

type Dress = (kit: HumanKit) => void;

const overshirt: Dress = ({
  add,
  torso,
  materials: { top, trim, under },
  width: w,
  torsoHeight: T,
  neckY,
  front: FRONT,
}) => {
  add(
    torso,
    block(0.15, 0.1, 0.03, 0.01, (v) => {
      if (v.y < 0) v.x *= 0.25;
    }),
    under,
    [0, neckY - 0.045, FRONT - 0.005],
    [0, 0, 0],
    'tee',
  );
  for (const s of [1, -1])
    add(
      torso,
      block(0.15, 0.075, 0.045, 0.014, (v) => {
        if (v.x * s < 0 && v.y < 0) v.y -= 0.03;
      }),
      top,
      [0.085 * s, neckY - 0.005, FRONT - 0.005],
      [-0.2, 0.2 * s, 0.42 * s],
      'collar',
    );
  add(torso, block(0.25, 0.06, 0.2, 0.02), top, [0, neckY + 0.015, -0.035], [0, 0, 0], 'collarBack');
  add(
    torso,
    box(0.045, T - 0.11, 0.008),
    trim,
    [0, 0.04 + (T - 0.11) / 2, FRONT + 0.002],
    [0, 0, 0],
    'placket',
  );
  for (let i = 0; i < 4; i++)
    add(
      torso,
      box(0.016, 0.016, 0.008),
      flat('#1b2226'),
      [0, 0.09 + i * 0.095, FRONT + 0.009],
      [0, 0, 0],
      'button',
    );
  add(torso, box(0.115, 0.125, 0.008), trim, [0.13 * w, neckY - 0.19, FRONT + 0.002], [0, 0, 0], 'pocket');
  add(torso, box(0.105, 0.105, 0.01), top, [0.13 * w, neckY - 0.2, FRONT + 0.004], [0, 0, 0], 'pocketFace');
};

const quarterzip: Dress = ({
  add,
  torso,
  materials: { trim, under },
  width: w,
  torsoHeight: T,
  neckY,
  front: FRONT,
}) => {
  for (let i = -6; i <= 6; i++)
    for (const z of [1, -1])
      if (i !== 0 || z < 0)
        add(
          torso,
          box(0.011, T - 0.13, 0.008),
          trim,
          [i * 0.029 * w, 0.045 + (T - 0.06) / 2, z * (FRONT + 0.001)],
          [0, 0, 0],
          'rib',
        );
  add(
    torso,
    block(0.13, 0.12, 0.03, 0.01, (v) => {
      if (v.y < 0) v.x *= 0.2;
    }),
    under,
    [0, neckY - 0.05, FRONT - 0.004],
    [0, 0, 0],
    'tee',
  );
  for (const s of [1, -1])
    add(
      torso,
      block(0.075, 0.13, 0.06, 0.018),
      trim,
      [0.085 * s, neckY + 0.005, FRONT - 0.035],
      [-0.12, 0.35 * s, -0.42 * s],
      'collar',
    );
  add(torso, block(0.26, 0.1, 0.19, 0.03), trim, [0, neckY + 0.02, -0.045], [0, 0, 0], 'collarBack');
  add(torso, box(0.014, 0.12, 0.01), flat('#15181a'), [0, neckY - 0.155, FRONT + 0.003], [0, 0, 0], 'zip');
  add(torso, box(0.02, 0.04, 0.014), flat('#c9ced1'), [0, neckY - 0.12, FRONT + 0.008], [0, 0, 0], 'zipPull');
};

const crew: Dress = ({ add, torso, materials: { trim }, neckY }) => {
  add(torso, block(0.26, 0.03, 0.25, 0.012), trim, [0, neckY - 0.004, 0.012], [0.12, 0, 0], 'collarBand');
};

export const TOPS: Record<HumanLook['top'], Dress> = { overshirt, quarterzip, crew };
