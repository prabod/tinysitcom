import * as THREE from 'three';
import { poseAt } from '../animation/pose.ts';
import type { Pose, PoseContext } from '../animation/types.ts';
import { CHARACTER_BUILDERS } from '../characters/index.ts';
import type { CharacterRig } from '../characters/rig.ts';
import { CHARACTERS, need, STYLES } from '../registry.ts';
import { World } from '../scene/world.ts';
import type { Timeline, Vec3 } from '../schema/timeline.ts';
import { SET_BUILDERS } from '../sets/index.ts';
import type { SetInstance } from '../sets/types.ts';
import { drawCaption, FONT, type Rect } from './captions.ts';
import { buildLights } from './lights.ts';
import { PostPass } from './post.ts';

export interface FrameReport {
  frame: number;
  t: number;
  shot: number;
  caption: Rect | null;
  actors: Record<string, { face: Rect; visible: boolean; pose: Pose; reachGap: number }>;
  props: Record<string, Vec3>;
}

/** Draws any frame of a timeline. Holds no time-dependent state: renderFrame(n) gives the same result in any order. */
export class Stage {
  readonly world: World;
  readonly #tl: Timeline;
  readonly #out: HTMLCanvasElement;
  readonly #g: CanvasRenderingContext2D;
  readonly #gl: THREE.WebGLRenderer;
  readonly #scene = new THREE.Scene();
  readonly #camera = new THREE.PerspectiveCamera(30, 9 / 16, 0.05, 30);
  readonly #post: PostPass;
  readonly #rigs: Record<string, CharacterRig> = {};
  readonly #sets = new Map<string, { set: SetInstance; lights: THREE.Group }>();
  readonly #w: number;
  readonly #h: number;

  constructor(canvas: HTMLCanvasElement, timeline: Timeline, width: number, height: number) {
    this.#tl = timeline;
    this.world = new World(timeline);
    this.#out = canvas;
    this.#w = width;
    this.#h = height;
    canvas.width = width;
    canvas.height = height;
    this.#g = canvas.getContext('2d', { willReadFrequently: true })!;
    const style = need(STYLES, timeline.style, 'style');
    // The 3D raster is the same size for draft and final, so both show the same picture.
    const iw = Math.round(timeline.width / style.pixelScale);
    const ih = Math.round(timeline.height / style.pixelScale);
    const surface = document.createElement('canvas');
    this.#gl = new THREE.WebGLRenderer({
      canvas: surface,
      antialias: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    if (!this.#gl.getContext()) throw new Error('WebGL is not available in this browser');
    this.#gl.setPixelRatio(1);
    this.#gl.setSize(iw, ih, false);
    this.#gl.shadowMap.enabled = true;
    this.#gl.shadowMap.type = THREE.PCFShadowMap;
    this.#post = new PostPass(iw, ih, style);
    this.#scene.background = new THREE.Color('#23383b');
    for (const c of timeline.cast) {
      const asset = need(CHARACTERS, c.asset, 'character');
      this.#rigs[c.id] = need(CHARACTER_BUILDERS, asset.builder, 'character builder')(asset);
      this.#scene.add(this.#rigs[c.id].root);
    }
    for (const s of timeline.scenes) this.#setFor(s.set, s.lighting);
  }

  static async loadFonts(url: string) {
    const f = await new FontFace(FONT, `url(${url})`).load();
    document.fonts.add(f);
    await document.fonts.ready;
  }

  #setFor(id: string, lighting: string) {
    const key = `${id}|${lighting}`;
    let e = this.#sets.get(key);
    if (!e) {
      const asset = this.world.setAt(this.#tl.scenes.find((s) => s.set === id)!.start);
      const l = need(asset.lighting, lighting, 'lighting preset');
      const lights = buildLights(l);
      e = { set: need(SET_BUILDERS, asset.builder, 'set builder')(l), lights };
      this.#sets.set(key, e);
      this.#scene.add(e.set.group, lights);
    }
    return e;
  }

  fingerprints() {
    return Object.fromEntries(
      Object.entries(this.#rigs).map(([k, r]) => [k, { asset: r.asset.id, ...r.fingerprint() }]),
    );
  }
  gpu(): string {
    const gl = this.#gl.getContext();
    const e = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  }

  /** Pose everything for frame n without rasterising. */
  #arrange(n: number): FrameReport {
    const t = (n + 1e-6) / this.#tl.fps;
    const w = this.world;
    const scene = w.sceneAt(t);
    const active = this.#setFor(scene.set, scene.lighting);
    const asset = w.setAt(t);
    for (const e of this.#sets.values()) e.set.group.visible = e.lights.visible = e === active;
    active.set.update(t, (p) => w.propState(p, t));
    const report: FrameReport = {
      frame: n,
      t,
      shot: this.#tl.shots.indexOf(w.shotAt(t)),
      caption: null,
      actors: {},
      props: {},
    };
    for (const [id, rig] of Object.entries(this.#rigs)) {
      const tr = this.#tl.actors[id];
      const here = tr.root.length > 0;
      rig.root.visible = here;
      if (!here) continue;
      const ctx: PoseContext = {
        actorId: id,
        seed: this.#tl.seed,
        dims: w.dims(id),
        locate: (target, at) =>
          w.locate(
            target,
            at,
            tr.clips.some((c) => c.clip === 'reach' && c.target === target && at >= c.start && at <= c.end),
          ),
      };
      const pose = poseAt(tr, t, ctx);
      rig.apply(pose);
      let gap = 0;
      for (const h of ['handL', 'handR'] as const)
        if (pose[h].reach > 0.99)
          gap = Math.max(gap, rig.handWorld(h).distanceTo(new THREE.Vector3(...pose[h].target)));
      report.actors[id] = { face: { x: 0, y: 0, w: 0, h: 0 }, visible: false, pose, reachGap: gap };
    }
    for (const [id, p] of Object.entries(asset.props)) {
      if (!p.movable && !p.home) continue;
      const o = active.set.props[id];
      const { pos, yaw, held } = w.prop(id, t);
      if (held) {
        const hand = this.#rigs[held.actor].handWorld(held.hand);
        const h = p.hold ?? [0, -p.grip[1], 0.12];
        o.position.set(
          hand.x + Math.cos(yaw) * h[0] + Math.sin(yaw) * h[2],
          hand.y + h[1],
          hand.z - Math.sin(yaw) * h[0] + Math.cos(yaw) * h[2],
        );
      } else o.position.set(...pos);
      o.rotation.y = yaw;
      report.props[id] = o.position.toArray() as Vec3;
    }
    const c = w.camera(t);
    this.#camera.fov = c.fov;
    this.#camera.aspect = this.#tl.width / this.#tl.height;
    this.#camera.position.set(...c.pos);
    this.#camera.lookAt(...c.look);
    this.#camera.setViewOffset(1000, 1000, 0, c.shiftY * 1000, 1000, 1000);
    this.#camera.updateProjectionMatrix();
    this.#camera.updateMatrixWorld(true);
    for (const [id, rig] of Object.entries(this.#rigs))
      if (report.actors[id]) {
        const pts = rig.faceCorners().map((p) => p.project(this.#camera));
        const xs = pts.map((p) => ((p.x + 1) / 2) * this.#w);
        const ys = pts.map((p) => ((1 - p.y) / 2) * this.#h);
        const front = pts.every((p) => p.z < 1);
        const face = {
          x: Math.min(...xs),
          y: Math.min(...ys),
          w: Math.max(...xs) - Math.min(...xs),
          h: Math.max(...ys) - Math.min(...ys),
        };
        report.actors[id].face = face;
        report.actors[id].visible =
          front && face.x + face.w > 0 && face.x < this.#w && face.y + face.h > 0 && face.y < this.#h;
      }
    return report;
  }

  renderFrame(n: number): FrameReport {
    if (!Number.isInteger(n) || n < 0 || n >= this.#tl.totalFrames)
      throw new RangeError(`Frame ${n} is outside 0-${this.#tl.totalFrames - 1}`);
    const report = this.#arrange(n);
    this.#gl.setRenderTarget(this.#post.target);
    this.#gl.render(this.#scene, this.#camera);
    this.#post.render(this.#gl);
    this.#g.imageSmoothingEnabled = this.#w < this.#tl.width && this.#w % this.#gl.domElement.width !== 0;
    this.#g.drawImage(this.#gl.domElement, 0, 0, this.#w, this.#h);
    report.caption = drawCaption(this.#g, this.#tl, report.t, this.#w, this.#h);
    return report;
  }

  inspectFrame(n: number): FrameReport {
    const r = this.#arrange(n);
    r.caption = null;
    const probe = document.createElement('canvas').getContext('2d')!;
    r.caption = drawCaption(probe, this.#tl, r.t, this.#w, this.#h);
    return r;
  }
  get canvas() {
    return this.#out;
  }
}
