/** Checks that every name in an episode refers to something that exists. */
import type { RefKind } from '../actions/define.ts';
import { ACTIONS } from '../actions/index.ts';
import { CAMERA_PRESETS } from '../camera/presets.ts';
import { SETS } from '../registry.ts';
import type { SetAsset } from './assets.ts';
import type { Beat, Episode } from './episode.ts';
import { bareWord } from './fields.ts';

type Path = (string | number)[];
type Report = (path: Path, message: string) => void;
type Scene = Episode['scenes'][number];

export function checkReferences(episode: Episode, report: Report): void {
  const beats = episode.scenes.flatMap((s) => s.beats);
  checkUnique(episode.cast, ['cast'], 'cast', report);
  checkUnique(episode.scenes, ['scenes'], 'scene', report);
  checkUnique(beats, ['scenes'], 'beat', report);
  const cast = new Set(episode.cast.map((c) => c.id));
  episode.scenes.forEach((scene, i) => {
    new SceneChecker(cast, SETS[scene.set], report).check(scene, ['scenes', i]);
  });
}

function checkUnique(items: { id: string }[], path: Path, what: string, report: Report) {
  const seen = new Set<string>();
  items.forEach(({ id }, i) => {
    if (seen.has(id)) report([...path, i], `duplicate ${what} id "${id}"`);
    seen.add(id);
  });
}

class SceneChecker {
  readonly #cast: ReadonlySet<string>;
  readonly #set: SetAsset;
  readonly #report: Report;

  constructor(cast: ReadonlySet<string>, set: SetAsset, report: Report) {
    this.#cast = cast;
    this.#set = set;
    this.#report = report;
  }

  check(scene: Scene, path: Path) {
    const known = Object.keys(this.#set.lighting);
    if (!known.includes(scene.lighting))
      this.#report([...path, 'lighting'], `unknown lighting "${scene.lighting}"; known: ${known.join(', ')}`);
    this.#checkStage(scene.stage, [...path, 'stage']);
    scene.beats.forEach((beat, i) => {
      this.#checkBeat(beat, [...path, 'beats', i]);
    });
  }

  /** One rule per kind of reference. Actions name these in their `refs`. */
  readonly #rules: Record<RefKind, (name: string) => string | undefined> = {
    actor: (name) => (this.#cast.has(name) ? undefined : `"${name}" is not in the cast`),
    anchor: (name) => (name in this.#set.anchors ? undefined : `unknown anchor "${name}"`),
    surface: (name) => (name in this.#set.surfaces ? undefined : `unknown surface "${name}"`),
    movableProp: (name) => (this.#set.props[name]?.movable ? undefined : `"${name}" is not a movable prop`),
    target: (name) => {
      const { props, anchors, surfaces } = this.#set;
      const exists =
        name === 'camera' || this.#cast.has(name) || name in props || name in anchors || name in surfaces;
      return exists ? undefined : `unknown target "${name}"`;
    },
  };

  #expect(kind: RefKind, name: string, path: Path) {
    const problem = this.#rules[kind](name);
    if (problem) this.#report(path, problem);
  }

  #expectState(prop: string, state: string, path: Path) {
    const asset = this.#set.props[prop];
    if (!asset) this.#report(path, `unknown prop "${prop}"`);
    else if (!asset.states.includes(state))
      this.#report(path, `prop "${prop}" has no state "${state}"; known: ${asset.states.join(', ')}`);
  }

  #checkStage(stage: Scene['stage'], path: Path) {
    const staged = stage.actors.map((a) => ({ id: a.actor }));
    checkUnique(staged, [...path, 'actors'], 'staged actor', this.#report);
    stage.actors.forEach((a, i) => {
      const at = [...path, 'actors', i];
      this.#expect('actor', a.actor, at);
      this.#expect('anchor', a.anchor, at);
      this.#expect('target', a.face, at);
      this.#expect('target', a.lookAt, at);
    });
    for (const id of this.#cast)
      if (!staged.some((a) => a.id === id))
        this.#report([...path, 'actors'], `cast member "${id}" is not staged in this scene`);
    stage.props.forEach((p, i) => {
      const at = [...path, 'props', i];
      if (!(p.prop in this.#set.props)) {
        this.#report(at, `unknown prop "${p.prop}"`);
        return;
      }
      if (p.at && p.heldBy) this.#report(at, 'use either "at" or "heldBy"');
      if (p.at || p.heldBy) this.#expect('movableProp', p.prop, at);
      if (p.at) this.#expect('surface', p.at, at);
      if (p.heldBy) this.#expect('actor', p.heldBy, at);
      if (p.state) this.#expectState(p.prop, p.state, at);
    });
  }

  #checkBeat(beat: Beat, path: Path) {
    this.#checkCamera(beat.camera, [...path, 'camera']);
    const { dialogue } = beat;
    const words = (dialogue?.text ?? '').split(/\s+/).map(bareWord);
    const expectWord = (word: string, at: Path) => {
      if (!words.includes(bareWord(word)))
        this.#report(at, `"${word}" is not a word in this beat's dialogue`);
    };
    const expectTime = ({ at: when }: { at: string }, at: Path) => {
      if (when.startsWith('dialogue') && !dialogue) this.#report(at, `"${when}" needs dialogue in this beat`);
      if (when.startsWith('word:')) expectWord(when.slice('word:'.length), at);
    };

    if (dialogue) {
      const at = [...path, 'dialogue'];
      this.#expect('actor', dialogue.speaker, [...at, 'speaker']);
      for (const [i, p] of dialogue.pauses.entries()) expectWord(p.afterWord, [...at, 'pauses', i]);
      for (const [i, w] of dialogue.emphasis.entries()) expectWord(w, [...at, 'emphasis', i]);
    } else if (beat.holdSec < 0.2 && !beat.waitForActions)
      this.#report([...path, 'holdSec'], 'a silent beat needs holdSec >= 0.2 or waitForActions');

    for (const [i, action] of beat.actions.entries()) {
      const at = [...path, 'actions', i];
      const definition = ACTIONS.get(action.clip)!;
      this.#expect('actor', action.actor, at);
      expectTime(action, at);
      for (const [field, kind] of Object.entries(definition.refs ?? {})) {
        const name = (action as Record<string, unknown>)[field];
        if (typeof name === 'string') this.#expect(kind as RefKind, name, at);
      }
      const problem = definition.check?.(action);
      if (problem) this.#report(at, problem);
    }
    for (const [i, p] of beat.props.entries()) {
      this.#expectState(p.prop, p.state, [...path, 'props', i]);
      expectTime(p, [...path, 'props', i]);
    }
    for (const [i, s] of beat.sfx.entries()) expectTime(s, [...path, 'sfx', i]);
  }

  #checkCamera(camera: Beat['camera'], path: Path) {
    const { subject, needsSecondary } = CAMERA_PRESETS[camera.preset];
    if (subject === 'actor') this.#expect('actor', camera.target, [...path, 'target']);
    else if (!(camera.target in this.#set.props))
      this.#report([...path, 'target'], `${camera.preset} shots need a prop target`);
    const second = camera.secondary;
    if (needsSecondary && (!second || !this.#cast.has(second) || second === camera.target))
      this.#report([...path, 'secondary'], `${camera.preset} needs a different cast member as "secondary"`);
  }
}
