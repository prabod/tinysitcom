import { block, flat } from '../../scene/geometry.ts';
import type { HumanKit } from './kit.ts';

/** Chin, and any beard or moustache. The chin rides on the jaw, so it follows speech. */
export function addFacialHair({ add, head, jaw, look, palette: c, materials: { skin } }: HumanKit) {
  const beard = look.beard === 'none' ? null : flat(c.beard);
  const jw = 0.47 * look.jaw;
  add(
    jaw,
    block(jw * (beard && look.beard !== 'moustache' ? 0.84 : 0.8), 0.08, 0.1, 0.03),
    beard && look.beard !== 'moustache' ? beard : look.beard === 'moustache' ? flat(c.stubble) : skin,
    [0, 0.05, beard && look.beard !== 'moustache' ? 0.16 : 0.153],
    [0, 0, 0],
    'chin',
  );
  if (look.beard !== 'none') {
    const m = beard!;
    const trimmed = look.beard === 'trimmed';
    const thick = look.beard === 'full' ? 0.036 : trimmed ? 0.024 : 0.028;
    const out = trimmed ? -0.008 : 0;
    if (trimmed) add(jaw, block(0.05, 0.03, 0.02, 0.008), m, [0, 0.077, 0.204], [0, 0, 0], 'soulPatch');
    for (const s of [1, -1]) {
      add(
        head,
        block(0.09, thick, 0.035, 0.012, (v) => {
          if (v.x * s > 0) v.y -= 0.014;
        }),
        m,
        [0.043 * s, trimmed ? 0.14 : 0.137, 0.207 + out * 0.6],
        [0, 0, 0],
        'moustache',
      );
      if (look.beard === 'moustache') continue;
      add(
        head,
        block(0.04, 0.15, 0.21, 0.016),
        m,
        [(jw / 2 - 0.004 + out) * s, 0.105, 0.055],
        [0, 0, -0.16 * s],
        'beardSide',
      );
      add(
        head,
        block(0.06, 0.12, 0.05, 0.018),
        m,
        [(jw / 2 - 0.036 + out) * s, 0.09, 0.172 + out],
        [0, 0.5 * s, -0.16 * s],
        'beardCorner',
      );
    }
  }
}
