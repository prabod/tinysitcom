import { block, type Deform } from '../../scene/geometry.ts';
import type { HumanLook } from '../../schema/assets.ts';
import type { HumanKit } from './kit.ts';

type Style = (kit: HumanKit) => void;

/** Clipped sides and back, under the longer hair on top. */
function fadedSides({ add, head, materials: { fade } }: HumanKit) {
  for (const s of [1, -1])
    add(head, block(0.03, 0.15, 0.27, 0.012), fade, [0.229 * s, 0.345, -0.045], [0, 0, 0.03 * s], 'fade');
  add(head, block(0.42, 0.24, 0.05, 0.02), fade, [0, 0.3, -0.19], [0.05, 0, 0], 'fadeBack');
}

/** Main block of hair on top of the skull. */
function addCap(
  { add, head, materials: { hair } }: HumanKit,
  height: number,
  depth: number,
  z: number,
  deform?: Deform,
) {
  add(head, block(0.48, height, depth, 0.045, deform), hair, [0, 0.4 + height / 2, z], [0, 0, 0], 'hair');
}

const crop: Style = (kit) => {
  const {
    add,
    head,
    materials: { hair, hairLight },
  } = kit;
  fadedSides(kit);
  addCap(kit, 0.095, 0.415, -0.012);
  [-0.18, -0.108, -0.036, 0.036, 0.108, 0.18].forEach((x, i) =>
    add(
      head,
      block(0.084, 0.075 + (i % 2) * 0.022, 0.05, 0.014),
      i % 2 ? hair : hairLight,
      [x, 0.425 - (i % 2) * 0.004, 0.192],
      [-0.08, 0, [0.16, -0.1, 0.12, -0.14, 0.08, -0.18][i]],
      'fringe',
    ),
  );
};

const quiff: Style = (kit) => {
  const {
    add,
    head,
    materials: { hair, hairLight },
  } = kit;
  fadedSides(kit);
  addCap(kit, 0.085, 0.37, -0.035, (v) => {
    if (v.y > 0) v.y += 0.03 * (v.z / 0.2 + 1) * 0.5;
  });
  [-0.165, -0.056, 0.056, 0.165].forEach((x, i) =>
    add(
      head,
      block(0.125, 0.09, 0.17, 0.028),
      i % 2 ? hair : hairLight,
      [x, 0.468 + [0.0, 0.014, 0.02, 0.006][i], 0.115],
      [-0.42, 0, [0.16, 0.1, 0.02, -0.12][i]],
      'quiff',
    ),
  );
};

const wavy: Style = (kit) => {
  const {
    add,
    head,
    materials: { hair, hairLight, fade },
  } = kit;
  fadedSides(kit);
  // Loose clumps over a rounded cap, fuller on top and slightly uneven at the hairline.
  addCap(kit, 0.1, 0.37, -0.035, (v) => {
    if (v.y > 0) {
      v.x *= 0.88;
      v.y += 0.02;
    }
  });
  const tones = [hair, hairLight, hair];
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 6; i++) {
      const k = row * 7 + i * 5;
      const u = (i - 2.5) / 2.5;
      const x = u * (0.2 - row * 0.008) + (row % 2) * 0.014;
      const lift = 0.022 * (1 - u * u);
      add(
        head,
        block(0.092, 0.082 + (k % 3) * 0.01, 0.105, 0.032),
        tones[k % 3],
        [x, 0.452 + lift + [0, 0.028, 0.03, 0.012][row] + (k % 4) * 0.005, 0.15 - row * 0.092],
        [-0.25 + (k % 5) * 0.12, (k % 7) * 0.22 - 0.6, -u * 0.35 + ((k % 3) - 1) * 0.22],
        'wave',
      );
    }
  for (const s of [1, -1])
    add(head, block(0.035, 0.1, 0.055, 0.012), fade, [0.228 * s, 0.375, 0.115], [0, 0, 0], 'temple');
};

const sweep: Style = (kit) => {
  const {
    add,
    head,
    materials: { hair, hairLight },
  } = kit;
  fadedSides(kit);
  addCap(kit, 0.105, 0.37, -0.035, (v) => {
    if (v.y > 0) {
      v.x *= 0.94;
      v.y += 0.012;
    }
  });
  [-0.165, -0.056, 0.056, 0.165].forEach((x, i) =>
    add(
      head,
      block(0.13, 0.1, 0.2, 0.032),
      i % 2 ? hair : hairLight,
      [x, 0.475 + [0.0, 0.016, 0.024, 0.01][i], 0.095],
      [-0.3, 0.12, [0.2, 0.12, -0.04, -0.2][i]],
      'sweep',
    ),
  );
};

/** Chin-length, with a side parting. */
const bob: Style = (kit) => {
  const {
    add,
    head,
    materials: { hair, hairLight },
  } = kit;
  addCap(kit, 0.12, 0.43, -0.015, (v) => {
    if (v.y > 0) v.x *= 0.86;
  });
  const flare: Deform = (v) => {
    if (v.y < 0) v.z *= 1.12;
  };
  for (const s of [1, -1]) {
    add(
      head,
      block(0.085, 0.4, 0.3, 0.035, flare),
      hair,
      [0.247 * s, 0.25, -0.06],
      [0, 0, 0.05 * s],
      'bobSide',
    );
    add(
      head,
      block(0.06, 0.3, 0.075, 0.025),
      hairLight,
      [0.243 * s, 0.29, 0.115],
      [0, 0, 0.07 * s],
      'bobFront',
    );
  }
  add(head, block(0.5, 0.42, 0.12, 0.045), hair, [0, 0.24, -0.2], [0.04, 0, 0], 'bobBack');
  // The fringe falls away from a parting left of centre.
  add(head, block(0.31, 0.085, 0.06, 0.024), hairLight, [-0.075, 0.432, 0.19], [-0.1, 0, 0.17], 'fringe');
  add(head, block(0.19, 0.08, 0.06, 0.024), hair, [0.15, 0.436, 0.188], [-0.1, 0, -0.28], 'fringe');
};

export const HAIR: Record<HumanLook['hair'], Style> = { crop, quiff, wavy, sweep, bob };
