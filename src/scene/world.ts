/** Pure world queries shared by the renderer, the compiler and tests: where things are at time t, and the camera. */
import { rootAt } from '../animation/locomotion.ts';
import { clamp, deg, lastAt, lerp3, smooth, wrapAngle } from '../animation/math.ts';
import { CAMERA_PRESETS } from '../camera/presets.ts';
import { CHARACTERS, need, SETS } from '../registry.ts';
import type { CharacterDims, SetAsset } from '../schema/assets.ts';
import type { CameraSpec, Shot, Timeline, Vec3 } from '../schema/timeline.ts';

export interface CameraState {
  pos: Vec3;
  look: Vec3;
  fov: number;
  /** Lens shift: how far above centre the look point sits, as a fraction of frame height. */
  shiftY: number;
}

export class World {
  readonly timeline: Timeline;
  constructor(timeline: Timeline) {
    this.timeline = timeline;
  }

  sceneAt(t: number) {
    const s = this.timeline.scenes;
    return s[
      Math.max(
        0,
        lastAt(s, t, (x) => x.start),
      )
    ];
  }
  setAt(t: number): SetAsset {
    return need(SETS, this.sceneAt(t).set, 'set');
  }
  shotAt(t: number): Shot {
    const s = this.timeline.shots;
    return s[
      Math.max(
        0,
        lastAt(s, t, (x) => x.start),
      )
    ];
  }
  dims(actor: string): CharacterDims {
    return need(CHARACTERS, this.timeline.cast.find((c) => c.id === actor)!.asset, 'character').dims;
  }
  isActor(id: string) {
    return Object.hasOwn(this.timeline.actors, id);
  }

  root(actor: string, t: number) {
    return rootAt(this.timeline.actors[actor].root, t, this.dims(actor).hip);
  }
  face(actor: string, t: number): Vec3 {
    const r = this.root(actor, t);
    const d = this.dims(actor);
    return [
      r.pos[0] + Math.sin(r.yaw) * d.halfWidth * 0.5,
      r.pos[1] + d.eyeHeight,
      r.pos[2] + Math.cos(r.yaw) * d.halfWidth * 0.5,
    ];
  }

  /** Base position of a prop. Held props use the holder's approximate hand; the renderer uses the exact one. */
  prop(id: string, t: number): { pos: Vec3; yaw: number; held?: { actor: string; hand: 'handL' | 'handR' } } {
    const fixed = need(this.setAt(t).props, id, 'prop').fixed;
    if (fixed) return { pos: fixed, yaw: 0 };
    const keys = this.timeline.props[id].keys;
    const k =
      keys[
        Math.max(
          0,
          lastAt(keys, t, (x) => x.t),
        )
      ];
    if (k.kind === 'at') return { pos: k.pos, yaw: k.yaw };
    if (k.kind === 'arc') {
      const u = clamp((t - k.t) / (k.end - k.t));
      const w = smooth(u);
      const pos = lerp3(k.from, k.to, w);
      pos[1] += Math.sin(Math.PI * u) * k.lift;
      return { pos, yaw: k.yaw0 + wrapAngle(k.yaw1 - k.yaw0) * w };
    }
    const r = this.root(k.actor, t);
    const d = this.dims(k.actor);
    const side = k.hand === 'handL' ? 0.35 : -0.35;
    const f = d.armLength * 0.95;
    const x = side * d.halfWidth;
    return {
      pos: [
        r.pos[0] + Math.sin(r.yaw) * f + Math.cos(r.yaw) * x,
        r.pos[1] + d.shoulderHeight * 0.75,
        r.pos[2] + Math.cos(r.yaw) * f - Math.sin(r.yaw) * x,
      ],
      yaw: r.yaw,
      held: { actor: k.actor, hand: k.hand },
    };
  }
  propState(id: string, t: number): { state: string; since: number } {
    const s = this.timeline.props[id]?.states ?? [];
    const i = lastAt(s, t, (x) => x.t);
    if (i < 0) return { state: need(this.setAt(t).props, id, 'prop').states[0], since: -Infinity };
    // The state a scene opens with was always there; only later ones are changes to animate.
    return { state: s[i].state, since: s[i].t <= this.sceneAt(t).start ? -Infinity : s[i].t };
  }

  /** Resolve a gaze, reach or point target. `grip` picks the prop's handle rather than its visual focus. */
  locate(target: string, t: number, grip = false): Vec3 {
    if (target === 'camera') return this.camera(t).pos;
    if (this.isActor(target)) return this.face(target, t);
    const set = this.setAt(t);
    if (Object.hasOwn(set.props, target)) {
      const { pos, yaw } = this.prop(target, t);
      const o = grip ? set.props[target].grip : set.props[target].focus;
      return [
        pos[0] + Math.cos(yaw) * o[0] + Math.sin(yaw) * o[2],
        pos[1] + o[1],
        pos[2] - Math.sin(yaw) * o[0] + Math.cos(yaw) * o[2],
      ];
    }
    return [...need({ ...set.anchors, ...set.surfaces }, target, 'target').pos] as Vec3;
  }

  camera(t: number): CameraState {
    const s = this.shotAt(t);
    return this.cameraFor(s.camera, s, t);
  }

  cameraFor(c: CameraSpec, shot: { start: number; end: number }, t: number): CameraState {
    const set = this.setAt(t);
    const u = clamp((t - shot.start) / Math.max(0.001, shot.end - shot.start));
    const aspect = this.timeline.width / this.timeline.height;
    const framing = CAMERA_PRESETS[c.preset].frame({
      spec: c,
      aspect,
      dims: (actor) => this.dims(actor),
      feet: (actor) => this.root(actor, t).pos,
      face: (actor) => this.face(actor, t),
      focus: (prop) => this.locate(prop, t),
      propSize: (prop) => need(set.props, prop, 'prop').size,
    });
    const { rise, fov, shiftY } = framing;
    let { look } = framing;
    let span = Math.max(framing.span, (framing.width ?? 0) / aspect);
    if (c.move?.kind === 'dolly') span *= 1 - c.move.amount * smooth(u);
    if (c.move?.kind === 'pan')
      look = [look[0] + c.move.amount * (smooth(u) - 0.5) * span * aspect, look[1], look[2]];
    const dist = (span * c.distanceScale) / (2 * Math.tan(deg(fov) / 2));
    const az = deg(c.azimuthDeg);
    const flat = dist / Math.hypot(1, rise);
    const pos: Vec3 = [
      look[0] + Math.sin(az) * flat,
      look[1] + rise * flat + c.heightOffset,
      look[2] + Math.cos(az) * flat,
    ];
    const { min, max } = set.cameraBounds;
    return { pos: pos.map((v, i) => clamp(v, min[i], max[i])) as Vec3, look, fov, shiftY };
  }
}
