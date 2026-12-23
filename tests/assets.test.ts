import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SOUND_IDS } from '../src/audio/sounds.ts';
import { CHARACTER_BUILDERS } from '../src/characters/index.ts';
import { loadShow } from '../src/director/shows.ts';
import { CHARACTERS, SETS, STYLES } from '../src/registry.ts';
import { CharacterAssetSchema, SetAssetSchema } from '../src/schema/assets.ts';
import { SET_BUILDERS } from '../src/sets/index.ts';
import { SPEECH_PROVIDERS } from '../src/speech/providers.ts';
import { loadVoices } from '../src/speech/service.ts';

describe('characters', () => {
  it.each(Object.values(CHARACTERS))('$id matches the schema and builds the same way twice', (asset) => {
    CharacterAssetSchema.parse(asset);
    const build = CHARACTER_BUILDERS[asset.builder];
    expect(build, `no builder "${asset.builder}"`).toBeDefined();
    const rig = build(asset);
    expect(rig.fingerprint()).toEqual(build(asset).fingerprint());
    const size = new THREE.Box3().setFromObject(rig.root).getSize(new THREE.Vector3());
    expect(Object.values(size).every(Number.isFinite)).toBe(true);
  });
});

describe('sets', () => {
  it.each(Object.values(SETS))('$id matches the schema and refers only to things that exist', (asset) => {
    SetAssetSchema.parse(asset);
    expect(SET_BUILDERS).toHaveProperty(asset.builder);
    for (const [id, prop] of Object.entries(asset.props)) {
      if (prop.home) expect(asset.surfaces, `${id} home`).toHaveProperty(prop.home);
      if (prop.movable) expect(prop.home, `${id} is movable, so it needs a home`).toBeDefined();
      const { lift, place, states = {}, loops = {} } = prop.sounds ?? {};
      for (const sound of [lift, place, ...Object.values(states), ...Object.values(loops)])
        if (sound) expect(SOUND_IDS).toContain(sound);
      for (const state of [...Object.keys(states), ...Object.keys(loops)])
        expect(prop.states).toContain(state);
    }
  });
});

describe('voices', () => {
  it('only configure providers that exist', () => {
    for (const voice of Object.values(loadVoices()))
      for (const provider of Object.keys(voice.providers)) expect(SPEECH_PROVIDERS).toHaveProperty(provider);
  });
});

describe('shows', () => {
  it('refer to registered assets', () => {
    const show = loadShow('smoko');
    expect(SETS).toHaveProperty(show.set);
    expect(STYLES).toHaveProperty(show.style);
    for (const member of show.cast) {
      expect(CHARACTERS).toHaveProperty(member.asset);
      expect(loadVoices()).toHaveProperty(member.voice);
    }
  });
  it('reject unknown names and paths', () => {
    expect(() => loadShow('nope')).toThrow(/Known: smoko/);
    expect(() => loadShow('../voices')).toThrow(/Unknown show/);
  });
});
