/** Builds one scene's tracks: puts everyone in place, then lets each action add its moves, clips and sounds. */

import type { ActionContext, ClipSpec, Stance } from '../actions/define.ts';
import { ACTIONS, type Action } from '../actions/index.ts';
import { deg, wrapAngle } from '../animation/math.ts';
import type { SoundId } from '../audio/sounds.ts';
import { CHARACTERS, SETS } from '../registry.ts';
import type { World } from '../scene/world.ts';
import type { SetAsset } from '../schema/assets.ts';
import type { Episode } from '../schema/episode.ts';
import type { ActorTracks, Hand, PropKey, RootSegment, Timeline, Vec3 } from '../schema/timeline.ts';

type Scene = Episode['scenes'][number];

export const emptyTracks = (): ActorTracks => ({
  root: [],
  clips: [],
  emotions: [],
  gaze: [],
  mouth: [],
  words: [],
  blinks: [],
  freezes: [],
  holds: [],
});

/** How far past its natural length an arm may stretch before a reach is rejected. */
const MAX_STRETCH = 1.5;

export class SceneBuilder {
  readonly #timeline: Timeline;
  readonly #world: World;
  readonly #set: SetAsset;
  readonly #start: number;

  constructor(timeline: Timeline, world: World, scene: Scene, start: number) {
    this.#timeline = timeline;
    this.#world = world;
    this.#set = SETS[scene.set];
    this.#start = start;
    this.#stage(scene.stage);
  }

  /** Put an action on the timeline. Returns when it ends. */
  addAction(action: Action, start: number, beatId: string): number {
    const definition = ACTIONS.get(action.clip)!;
    const where = `Beat "${beatId}", ${action.clip} by ${action.actor}`;
    const authored = 'durationSec' in action ? action.durationSec : undefined;
    return definition.compile(
      action,
      this.#context(action, start, authored ?? definition.defaultSec ?? 0, where),
    );
  }

  /** Sounds that follow from prop states, such as a kettle that boils for as long as it is on. */
  addPropSounds(sceneEnd: number) {
    for (const [id, asset] of Object.entries(this.#set.props)) {
      const states = this.#timeline.props[id].states
        .filter((s) => s.t >= this.#start)
        .sort((a, b) => a.t - b.t);
      states.forEach(({ t, state }, i) => {
        const once = asset.sounds?.states?.[state];
        if (once && i > 0) this.#sound(once as SoundId, t, `state:${id}`);
        const loop = asset.sounds?.loops?.[state];
        if (loop) {
          const end = Math.min(sceneEnd, states[i + 1]?.t ?? Infinity);
          this.#timeline.sfx.push({ id: loop as SoundId, t, end, gainDb: 0, source: `loop:${id}` });
        }
      });
    }
  }

  // --- Staging ---

  #stage(stage: Scene['stage']) {
    const { actors } = this.#timeline;
    const t = this.#start;
    for (const { actor, anchor } of stage.actors) {
      const spot = this.#set.anchors[anchor];
      actors[actor].root.push({ kind: 'place', t, end: t, pos: spot.pos, yaw: deg(spot.yawDeg) });
    }
    this.#emptyHands();
    this.#stageProps(stage.props);
    // Facing comes last because it may depend on where the other actors and the props ended up.
    for (const { actor, anchor, face, lookAt, emotion } of stage.actors) {
      const place = actors[actor].root.at(-1) as Extract<RootSegment, { kind: 'place' }>;
      // Facing the camera keeps the anchor's own angle, unless that angle has its back to us.
      if (face !== 'camera' || this.#set.anchors[anchor].yawDeg === 180)
        place.yaw = this.#yawTowards(place.pos, face);
      actors[actor].gaze.push({ t, target: lookAt });
      actors[actor].emotions.push({ t, emotion, intensity: 1 });
    }
  }

  /** Nothing is carried from one scene into the next. */
  #emptyHands() {
    for (const tracks of Object.values(this.#timeline.actors))
      for (const hand of ['handL', 'handR'] as const)
        if (tracks.holds.filter((h) => h.hand === hand).at(-1)?.prop)
          tracks.holds.push({ t: this.#start, hand, prop: null });
  }

  #stageProps(staged: Scene['stage']['props']) {
    const { actors, props } = this.#timeline;
    const t = this.#start;
    for (const [id, asset] of Object.entries(this.#set.props)) {
      const choice = staged.find((s) => s.prop === id);
      props[id] ??= { keys: [], states: [] };
      if (choice?.heldBy) {
        props[id].keys.push({ kind: 'held', t, actor: choice.heldBy, hand: choice.hand });
        actors[choice.heldBy].holds.push({ t, hand: choice.hand, prop: id });
      } else if (asset.home) {
        const spot = this.#set.surfaces[choice?.at ?? asset.home];
        props[id].keys.push({ kind: 'at', t, pos: spot.pos, yaw: deg(spot.yawDeg) });
      }
      props[id].states.push({ t, state: choice?.state ?? asset.states[0] });
    }
  }

  // --- Queries ---

  #dims(actor: string) {
    return CHARACTERS[this.#timeline.cast.find((c) => c.id === actor)!.asset].dims;
  }

  #stance(actor: string): Stance {
    const last = this.#timeline.actors[actor].root.at(-1)!;
    return {
      pos: last.kind === 'walk' ? last.to : last.pos,
      yaw: last.kind === 'turn' ? last.yaw1 : last.yaw,
    };
  }

  #position(target: string): Vec3 {
    if (target in this.#timeline.actors) return this.#stance(target).pos;
    if (target in this.#set.props) return this.#world.prop(target, Infinity).pos;
    return (this.#set.anchors[target] ?? this.#set.surfaces[target]).pos;
  }

  /** As a facing direction, "camera" means the open side of the set (+z). */
  #yawTowards(from: Vec3, target: string): number {
    if (target === 'camera') return 0;
    const to = this.#position(target);
    return Math.atan2(to[0] - from[0], to[2] - from[2]);
  }

  /** Distance from a shoulder to a point, for a character standing where its last move leaves it. */
  #shoulderDistance(actor: string, hand: Hand, point: Vec3): number {
    const { pos, yaw } = this.#stance(actor);
    const { halfWidth, shoulderHeight } = this.#dims(actor);
    const x = (hand === 'handL' ? 1 : -1) * halfWidth * 0.72;
    return Math.hypot(
      point[0] - (pos[0] + Math.cos(yaw) * x + Math.sin(yaw) * 0.1),
      point[1] - (pos[1] + shoulderHeight - 0.08),
      point[2] - (pos[2] - Math.sin(yaw) * x + Math.cos(yaw) * 0.1),
    );
  }

  #sound(id: SoundId, t: number, source: string, gainDb = 0) {
    this.#timeline.sfx.push({ id, t, gainDb, source });
  }

  // --- The interface actions work through ---

  #context(action: Action, start: number, length: number, where: string): ActionContext {
    const { actor } = action;
    const { actors, props } = this.#timeline;
    const tracks = actors[actor];
    const fail = (message: string): never => {
      throw new Error(`${where}: ${message}`);
    };
    const addMove = (segment: RootSegment) => {
      const busyUntil = tracks.root.at(-1)!.end;
      if (segment.t < busyUntil - 1e-6)
        fail(
          `starts at ${segment.t.toFixed(2)} s while an earlier move runs until ${busyUntil.toFixed(2)} s`,
        );
      tracks.root.push(segment);
      return segment.end;
    };
    return {
      start,
      length,
      sceneStart: this.#start,
      set: this.#set,
      tracks,
      fail,
      addMove,
      tracksOf: (id) => actors[id],
      dims: (id) => this.#dims(id),
      stance: (id) => this.#stance(id),
      yawTowards: (from, target) => this.#yawTowards(from, target),
      addClip: (clip: ClipSpec, from = start, to = start + length) => {
        tracks.clips.push({ start: from, end: to, intensity: action.intensity, sign: 1, ...clip });
        return to;
      },
      addTurn: (from, yaw1, seconds) => {
        const { pos, yaw: yaw0 } = this.#stance(actor);
        const angle = Math.abs(wrapAngle(yaw1 - yaw0));
        if (angle < 0.03) return from;
        return addMove({
          kind: 'turn',
          t: from,
          end: from + (seconds ?? 0.2 + 0.2 * angle),
          pos,
          yaw0,
          yaw1,
        });
      },
      addSound: (id, t, source, gainDb) => this.#sound(id, t, source, gainDb),
      prop: (id) => props[id],
      propKey: (id): PropKey => props[id].keys.at(-1)!,
      addPropSound: (id, which, t) => {
        const sound = this.#set.props[id].sounds?.[which];
        if (sound) this.#sound(sound as SoundId, t, `${which}:${id}`);
      },
      assertReach: (hand, point, gripHeight = 0) => {
        const distance = this.#shoulderDistance(actor, hand, [point[0], point[1] + gripHeight, point[2]]);
        const limit = this.#dims(actor).armLength * MAX_STRETCH;
        if (distance > limit)
          fail(
            `target is ${distance.toFixed(2)} m from the shoulder; ${actor} can reach ${limit.toFixed(2)} m`,
          );
      },
    };
  }
}
