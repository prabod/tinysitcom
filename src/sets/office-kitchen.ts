import * as THREE from 'three';
import { clamp, lerp, smooth } from '../animation/math.ts';
import { block, box, cyl, flat, mesh, pixelTexture } from '../scene/geometry.ts';
import type { Lighting } from '../schema/assets.ts';
import { hashNoise } from '../util/rng.ts';
import type { SetInstance } from './types.ts';

const C = {
  wall: '#8db7ab',
  dado: '#4f857f',
  rail: '#e9dfc3',
  cupboard: '#2f6469',
  cupboardLight: '#3b777b',
  timber: '#cf9a58',
  cream: '#efe6cd',
  steel: '#aebdbf',
  terracotta: '#c4593a',
  dark: '#23383b',
  mustard: '#e0a72e',
};

export function buildOfficeKitchen(light: Lighting): SetInstance {
  const group = new THREE.Group();
  const props: Record<string, THREE.Object3D> = {};
  const add = (...o: THREE.Object3D[]) => group.add(...o);

  // Shell. The side facing the camera is open.
  const lino = pixelTexture(
    32,
    32,
    (g) => {
      g.fillStyle = '#d9cba6';
      g.fillRect(0, 0, 32, 32);
      g.fillStyle = '#b7b897';
      g.fillRect(0, 0, 16, 16);
      g.fillRect(16, 16, 16, 16);
      for (let i = 0; i < 46; i++) {
        g.fillStyle = i % 2 ? '#0000000f' : '#ffffff1a';
        g.fillRect(Math.floor(hashNoise(3, i) * 32), Math.floor(hashNoise(4, i) * 32), 1, 1);
      }
    },
    [6.5, 6.5],
  );
  const floor = mesh(
    new THREE.PlaneGeometry(5.6, 5.6),
    new THREE.MeshLambertMaterial({ map: lino }),
    [0, 0, 1.2],
    [-Math.PI / 2, 0, 0],
    'floor',
  );
  floor.castShadow = false;
  add(floor);
  // Back wall with an opening for the door (x -2.25 to -1.31). Tall enough to fill the top of a wide shot.
  const wall = flat(C.wall);
  const dado = flat(C.dado);
  const rail = flat(C.rail);
  add(
    mesh(box(4.0, 3.8, 0.1), wall, [0.7, 1.9, -1.65]),
    mesh(box(0.55, 3.8, 0.1), wall, [-2.52, 1.9, -1.65]),
    mesh(box(0.95, 2.1, 0.1), wall, [-1.78, 2.75, -1.65]),
  );
  add(
    mesh(box(3.92, 0.75, 0.03), dado, [0.7, 0.375, -1.59]),
    mesh(box(0.5, 0.75, 0.03), dado, [-2.52, 0.375, -1.59]),
    mesh(box(3.92, 0.05, 0.05), rail, [0.7, 0.77, -1.58]),
    mesh(box(0.5, 0.05, 0.05), rail, [-2.52, 0.77, -1.58]),
  );
  // Side walls cast no shadow; low sun would otherwise black out half the room.
  for (const s of [-1, 1]) {
    const w = mesh(box(0.1, 3.8, 5), wall, [2.75 * s, 1.9, 0.9]);
    w.castShadow = false;
    add(w);
  }
  for (const s of [-1, 1])
    add(
      mesh(box(0.03, 0.75, 5), dado, [2.69 * s, 0.375, 0.9]),
      mesh(box(0.05, 0.05, 5), rail, [2.68 * s, 0.77, 0.9]),
    );
  // Corridor glimpsed through the door.
  add(
    mesh(box(1.6, 2.2, 0.05), flat('#d8c79c'), [-1.78, 1.1, -2.8]),
    mesh(box(1.6, 0.04, 1.1), flat('#8b7f68'), [-1.78, -0.021, -2.13]),
    mesh(box(0.05, 2.2, 1.1), flat('#c4b286'), [-2.4, 1.1, -2.26]),
    mesh(box(0.05, 2.2, 1.1), flat('#c4b286'), [-1.16, 1.1, -2.26]),
  );
  const poster = pixelTexture(24, 32, (g) => {
    g.fillStyle = '#2f6469';
    g.fillRect(0, 0, 24, 32);
    g.fillStyle = '#e0a72e';
    g.fillRect(4, 5, 16, 11);
    g.fillStyle = '#efe6cd';
    g.fillRect(4, 20, 16, 2);
    g.fillRect(4, 24, 11, 2);
  });
  add(
    mesh(
      new THREE.PlaneGeometry(0.42, 0.56),
      new THREE.MeshLambertMaterial({ map: poster }),
      [-1.72, 1.12, -2.77],
    ),
  );

  // Door: hinge on its left edge, swings into the corridor.
  for (const x of [-2.28, -1.28]) add(mesh(box(0.08, 1.74, 0.16), rail, [x, 0.87, -1.62]));
  add(mesh(box(1.08, 0.08, 0.16), rail, [-1.78, 1.74, -1.62]));
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-2.24, 0, -1.64);
  doorPivot.add(
    mesh(block(0.92, 1.68, 0.06, 0.015), flat(C.terracotta), [0.46, 0.85, 0]),
    mesh(box(0.42, 0.42, 0.07), flat('#f5dfa8'), [0.46, 1.32, 0]),
    mesh(cyl(0.035, 0.035, 0.14, 8), flat(C.mustard), [0.82, 0.78, 0], [Math.PI / 2, 0, 0]),
  );
  add(doorPivot);
  props.door = doorPivot;

  // Counter run: x -0.22 to 2.1.
  add(
    mesh(block(2.32, 0.7, 0.52, 0.02), flat(C.cupboard), [0.94, 0.42, -1.33]),
    mesh(box(2.3, 0.08, 0.46), flat(C.dark), [0.94, 0.04, -1.33]),
    mesh(block(2.42, 0.07, 0.62, 0.02), flat(C.timber), [0.94, 0.795, -1.29]),
  );
  for (let i = 0; i < 4; i++)
    add(
      mesh(block(0.52, 0.56, 0.03, 0.012), flat(C.cupboardLight), [0.07 + i * 0.58, 0.4, -1.06]),
      mesh(box(0.14, 0.03, 0.03), flat(C.mustard), [0.07 + i * 0.58, 0.6, -1.03]),
    );
  const tiles = pixelTexture(
    16,
    16,
    (g) => {
      g.fillStyle = '#cfe0d3';
      g.fillRect(0, 0, 16, 16);
      g.fillStyle = '#e8eede';
      g.fillRect(0, 0, 15, 7);
      g.fillRect(0, 8, 7, 7);
      g.fillRect(8, 8, 8, 7);
    },
    [9, 2],
  );
  add(mesh(box(2.34, 0.4, 0.02), new THREE.MeshLambertMaterial({ map: tiles }), [0.94, 1.03, -1.585]));
  // Upper cupboards and window.
  add(
    mesh(block(0.98, 0.62, 0.34, 0.02), flat(C.cupboard), [0.52, 1.98, -1.43]),
    mesh(block(0.44, 0.54, 0.03, 0.012), flat(C.cupboardLight), [0.29, 1.98, -1.25]),
    mesh(block(0.44, 0.54, 0.03, 0.012), flat(C.cupboardLight), [0.76, 1.98, -1.25]),
  );
  const sky = pixelTexture(24, 24, (g) => {
    g.fillStyle = light.window;
    g.fillRect(0, 0, 24, 24);
    g.fillStyle = '#7fa27f';
    g.fillRect(0, 17, 24, 7);
    g.fillStyle = '#5f8a6e';
    g.fillRect(3, 12, 7, 8);
    g.fillRect(14, 14, 8, 6);
    g.fillStyle = '#8a6a4a';
    g.fillRect(6, 16, 1, 6);
  });
  add(
    mesh(
      new THREE.PlaneGeometry(0.82, 0.86),
      new THREE.MeshBasicMaterial({ map: sky }),
      [1.58, 1.76, -1.592],
    ),
  );
  for (const [x, y, w, h] of [
    [1.58, 2.21, 0.94, 0.06],
    [1.58, 1.31, 1.0, 0.07],
    [1.14, 1.76, 0.06, 0.9],
    [2.02, 1.76, 0.06, 0.9],
    [1.58, 1.76, 0.035, 0.86],
    [1.58, 1.76, 0.84, 0.035],
  ])
    add(mesh(box(w, h, 0.07), rail, [x, y, -1.57]));
  // Bar fridge with magnets and a passive-aggressive note.
  const fridge = new THREE.Group();
  fridge.position.set(-0.68, 0, -1.2);
  fridge.add(
    mesh(block(0.74, 0.96, 0.66, 0.05), flat(C.cream), [0, 0.49, 0]),
    mesh(box(0.7, 0.018, 0.02), flat('#b9b094'), [0, 0.76, 0.332]),
    mesh(block(0.04, 0.32, 0.05, 0.012), flat(C.steel), [0.28, 0.54, 0.35]),
    mesh(block(0.16, 0.03, 0.05, 0.01), flat(C.steel), [0.2, 0.85, 0.345]),
  );
  const note = pixelTexture(32, 32, (g) => {
    g.fillStyle = '#ffe680';
    g.fillRect(0, 0, 32, 32);
    g.fillStyle = '#4a4030';
    for (const [y, w] of [
      [6, 22],
      [12, 18],
      [18, 24],
      [24, 12],
    ])
      g.fillRect(4, y, w, 2);
  });
  fridge.add(
    mesh(
      new THREE.PlaneGeometry(0.19, 0.19),
      new THREE.MeshLambertMaterial({ map: note }),
      [-0.12, 0.52, 0.335],
      [0, 0, 0.07],
    ),
    mesh(box(0.05, 0.05, 0.02), flat(C.terracotta), [-0.12, 0.62, 0.34]),
    mesh(box(0.05, 0.05, 0.02), flat(C.dado), [-0.24, 0.87, 0.34]),
  );
  add(fridge);
  props.fridge = fridge;
  // Noticeboard: roster, chart and memo drawn as pixels.
  const board = pixelTexture(64, 48, (g) => {
    g.fillStyle = '#c48f56';
    g.fillRect(0, 0, 64, 48);
    for (let i = 0; i < 120; i++) {
      g.fillStyle = i % 2 ? '#b27d46' : '#d6a56c';
      g.fillRect(Math.floor(hashNoise(7, i) * 64), Math.floor(hashNoise(8, i) * 48), 1, 1);
    }
    const paper = (x: number, y: number, w: number, h: number, col: string) => {
      g.fillStyle = '#7c5630';
      g.fillRect(x + 1, y + 1, w, h);
      g.fillStyle = col;
      g.fillRect(x, y, w, h);
      g.fillStyle = '#c4593a';
      g.fillRect(x + w / 2 - 1, y - 1, 2, 2);
    };
    paper(4, 5, 20, 26, '#fbf5e2');
    g.fillStyle = '#5c6d6d';
    for (let y = 10; y < 28; y += 4) g.fillRect(7, y, 13, 1);
    paper(28, 4, 16, 16, '#ffe680');
    paper(47, 7, 13, 18, '#bfe0dc');
    paper(28, 25, 30, 17, '#fbf5e2');
    g.fillStyle = '#c4593a';
    [4, 7, 5, 9, 2].forEach((h, i) => g.fillRect(32 + i * 5, 39 - h, 3, h));
  });
  props.noticeboard = mesh(
    box(0.72, 0.54, 0.04),
    new THREE.MeshLambertMaterial({ map: board }),
    [-0.12, 1.62, -1.58],
  );
  add(props.noticeboard);
  // Pot plant and chair fill the near corners.
  const plant = new THREE.Group();
  plant.position.set(2.3, 0, -0.1);
  plant.add(mesh(cyl(0.19, 0.14, 0.3, 8), flat(C.terracotta), [0, 0.15, 0]));
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9;
    plant.add(
      mesh(
        block(0.13, 0.62, 0.03, 0.012, (v) => {
          const k = (v.y + 0.31) / 0.62;
          v.x *= Math.sin(Math.PI * (0.15 + 0.8 * k));
          v.z += k * k * 0.16;
        }),
        flat(i % 2 ? '#4f8f5f' : '#3c7650'),
        [Math.sin(a) * 0.07, 0.55, Math.cos(a) * 0.07],
        [0.25, a, 0],
      ),
    );
  }
  add(plant);
  const chair = new THREE.Group();
  chair.position.set(2.15, 0, 0.85);
  chair.rotation.y = -Math.PI / 3;
  chair.add(
    mesh(block(0.52, 0.06, 0.5, 0.02), flat(C.mustard), [0, 0.33, 0]),
    mesh(block(0.5, 0.36, 0.05, 0.02), flat(C.mustard), [0, 0.68, -0.24], [-0.12, 0, 0]),
  );
  for (const x of [-0.2, 0.2])
    for (const z of [-0.2, 0.2]) chair.add(mesh(cyl(0.02, 0.02, 0.32, 6), flat(C.steel), [x, 0.16, z]));
  add(chair);
  // Low table.
  add(mesh(block(1.02, 0.06, 0.56, 0.02), flat(C.timber), [0.75, 0.43, 0.46], [0, 0, 0], 'table'));
  for (const x of [0.32, 1.18])
    for (const z of [0.26, 0.66]) add(mesh(cyl(0.032, 0.024, 0.41, 6), flat('#8d6233'), [x, 0.205, z]));
  // Counter dressing: jar and stacked cups.
  add(
    mesh(cyl(0.07, 0.07, 0.16, 8), flat('#d9ece6'), [1.98, 0.91, -1.4]),
    mesh(cyl(0.075, 0.075, 0.03, 8), flat(C.terracotta), [1.98, 1.005, -1.4]),
  );

  // --- Props. Origins sit on their base. ---
  const tin = new THREE.Group();
  const tinSide = pixelTexture(48, 12, (g) => {
    g.fillStyle = '#b3352f';
    g.fillRect(0, 0, 48, 12);
    g.fillStyle = '#f0c65a';
    g.fillRect(0, 1, 48, 1);
    g.fillRect(0, 10, 48, 1);
    for (let i = 0; i < 6; i++) {
      g.fillStyle = '#f3dfae';
      g.fillRect(i * 8 + 2, 4, 4, 4);
      g.fillStyle = '#b98442';
      g.fillRect(i * 8 + 3, 5, 2, 2);
    }
  });
  tin.add(
    mesh(
      new THREE.CylinderGeometry(0.17, 0.17, 0.15, 14, 1, true),
      new THREE.MeshLambertMaterial({ map: tinSide }),
      [0, 0.078, 0],
    ),
    mesh(
      new THREE.CylinderGeometry(0.163, 0.163, 0.14, 14, 1, true),
      flat('#8f9ba0', { side: THREE.BackSide }),
      [0, 0.08, 0],
    ),
    mesh(cyl(0.166, 0.166, 0.01, 14), flat('#cfd6d6'), [0, 0.008, 0]),
    mesh(new THREE.TorusGeometry(0.167, 0.008, 4, 14), flat('#f0c65a'), [0, 0.153, 0], [Math.PI / 2, 0, 0]),
  );
  for (let i = 0; i < 7; i++)
    tin.add(
      mesh(
        box(0.018, 0.008, 0.014),
        flat('#b98442'),
        [(hashNoise(21, i) - 0.5) * 0.2, 0.018, (hashNoise(22, i) - 0.5) * 0.2],
        [0, i, 0],
        'crumb',
      ),
    );
  const stock = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const b = biscuit(false);
    b.position.set(Math.cos(i * 1.05) * 0.085, 0.05 + (i % 2) * 0.03, Math.sin(i * 1.05) * 0.085);
    b.rotation.x = -Math.PI / 2 + 0.25;
    stock.add(b);
  }
  tin.add(stock);
  props.biscuit_tin = tin;
  const lid = new THREE.Group();
  lid.add(
    mesh(cyl(0.178, 0.178, 0.035, 14), flat('#b3352f'), [0, 0.0175, 0]),
    mesh(cyl(0.13, 0.15, 0.012, 14), flat('#f0c65a'), [0, 0.04, 0]),
    mesh(cyl(0.035, 0.025, 0.035, 8), flat('#f0c65a'), [0, 0.062, 0]),
  );
  props.biscuit_tin_lid = lid;
  const mug = new THREE.Group();
  mug.add(
    mesh(cyl(0.075, 0.068, 0.15, 10), flat('#f5efdc'), [0, 0.075, 0]),
    mesh(cyl(0.0765, 0.0745, 0.04, 10), flat('#e8543f'), [0, 0.085, 0]),
    mesh(cyl(0.062, 0.062, 0.004, 10), flat('#7a4a26'), [0, 0.15, 0]),
    mesh(new THREE.TorusGeometry(0.045, 0.013, 5, 8), flat('#f5efdc'), [0.09, 0.078, 0]),
  );
  props.mug = mug;
  const whole = biscuit(false);
  const bitten = biscuit(true);
  const bis = new THREE.Group();
  bis.add(whole, bitten);
  props.biscuit = bis;
  const kettle = new THREE.Group();
  kettle.add(
    mesh(cyl(0.1, 0.135, 0.22, 10), flat('#e07a3a'), [0, 0.13, 0]),
    mesh(cyl(0.145, 0.145, 0.025, 10), flat(C.dark), [0, 0.012, 0]),
    mesh(cyl(0.085, 0.1, 0.025, 10), flat(C.dark), [0, 0.25, 0]),
    mesh(cyl(0.02, 0.02, 0.03, 6), flat(C.dark), [0, 0.275, 0]),
    mesh(block(0.09, 0.05, 0.06, 0.015), flat('#e07a3a'), [-0.13, 0.2, 0], [0, 0, -0.5]),
    mesh(
      new THREE.TorusGeometry(0.085, 0.018, 5, 8, Math.PI),
      flat(C.dark),
      [0.12, 0.15, 0],
      [0, 0, -Math.PI / 2],
    ),
  );
  const lamp = mesh(
    box(0.03, 0.02, 0.02),
    new THREE.MeshBasicMaterial({ color: '#ff5a36' }),
    [0.06, 0.05, 0.135],
  );
  kettle.add(lamp);
  const steam = steamPuffs(6);
  steam.group.position.set(-0.17, 0.26, 0);
  kettle.add(steam.group);
  props.kettle = kettle;
  const mugSteam = steamPuffs(3, 0.55);
  mugSteam.group.position.y = 0.16;
  mug.add(mugSteam.group);
  for (const k of ['biscuit_tin', 'biscuit_tin_lid', 'mug', 'biscuit', 'kettle']) add(props[k]);

  return {
    group,
    props,
    update(t, state) {
      const door = state('door');
      const d = door.since === -Infinity ? 1 : smooth((t - door.since) / 0.55);
      doorPivot.rotation.y = (door.state === 'open' ? d : 1 - d) * 1.75;
      stock.visible = state('biscuit_tin').state === 'full';
      whole.visible = state('biscuit').state === 'whole';
      bitten.visible = !whole.visible;
      const k = state('kettle');
      lamp.visible = k.state === 'boiling';
      const fade = k.state === 'boiling' ? 1 : k.since === -Infinity ? 0 : 1 - clamp((t - k.since) / 1.1);
      steam.update(t, fade);
      // A boiling kettle rattles.
      kettle.rotation.z = k.state === 'boiling' ? Math.sin(t * 47) * 0.012 : 0;
      mugSteam.update(t * 0.6, state('mug').state === 'steaming' ? 0.8 : 0);
    },
  };
}

function biscuit(bite: boolean): THREE.Group {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  const r = 0.085;
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const inBite = bite && a > 0.5 && a < 2.7;
    const k = inBite ? 0.2 + 0.16 * (i % 2) : 1;
    const x = Math.cos(a) * r * k;
    const y = Math.sin(a) * r * k;
    if (i) s.lineTo(x, y);
    else s.moveTo(x, y);
  }
  g.add(
    mesh(
      new THREE.ExtrudeGeometry(s, { depth: 0.024, bevelEnabled: false }),
      flat('#d79a4c'),
      [0, 0, -0.012],
    ),
  );
  for (const [x, y] of [
    [-0.035, 0.0],
    [0.02, -0.04],
    [-0.01, -0.02],
    [0.04, 0.005],
    [-0.045, -0.035],
  ])
    for (const z of [0.014, -0.014]) g.add(mesh(box(0.018, 0.016, 0.008), flat('#5d3219'), [x, y, z]));
  return g;
}

function steamPuffs(n: number, scale = 1) {
  const group = new THREE.Group();
  const puffs = Array.from({ length: n }, () => {
    const m = mesh(
      new THREE.IcosahedronGeometry(0.045 * scale, 0),
      new THREE.MeshBasicMaterial({ color: '#f4f7f2', transparent: true, depthWrite: false }),
    );
    m.castShadow = m.receiveShadow = false;
    group.add(m);
    return m;
  });
  return {
    group,
    update(t: number, amount: number) {
      group.visible = amount > 0.01;
      puffs.forEach((m, i) => {
        const u = (((t * 0.9 + i / n) % 1) + 1) % 1;
        m.position.set((Math.sin(t * 2.2 + i * 2.1) * 0.05 - 0.05 * u) * scale, u * 0.42 * scale, 0);
        m.scale.setScalar(lerp(0.5, 1.7, u));
        m.rotation.set(t + i, i, 0);
        (m.material as THREE.MeshBasicMaterial).opacity = 0.6 * amount * Math.sin(Math.PI * u);
      });
    },
  };
}
