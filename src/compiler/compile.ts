/**
 * Turns a validated episode and its recorded speech into a timeline: exact times for every shot, move, mouth shape,
 * caption and sound. Speech sets the pace. The renderer needs nothing else.
 */
import { SAMPLE_RATE } from '../audio/wav.ts';
import { World } from '../scene/world.ts';
import type { Beat, Episode } from '../schema/episode.ts';
import { bareWord } from '../schema/fields.ts';
import type { ActorTracks, CameraSpec, Timeline } from '../schema/timeline.ts';
import type { PreparedLine, SpeechService } from '../speech/service.ts';
import { hashNoise, seedFrom } from '../util/rng.ts';
import { captionLine } from './caption-lines.ts';
import { checkTimeline } from './check.ts';
import { emptyTracks, SceneBuilder } from './scene-builder.ts';
import { applyCutOff, applyPauses, cueLevel, loudLevel } from './speech-edits.ts';

/** Record of what was said, by which voice, and where its timings came from. */
export interface LineAlignment {
  beat: string;
  speaker: string;
  text: string;
  voice: PreparedLine['voice'];
  speechKey: string;
  timingSource: string;
  lipSource: string;
  startSec: number;
  durationSec: number;
  words: PreparedLine['words'];
  visemes: PreparedLine['cues'];
}
export interface Compiled {
  timeline: Timeline;
  /** Speech by `CompiledLine.audioKey`. */
  audio: Map<string, PreparedLine>;
  alignment: {
    version: 1;
    episodeId: string;
    provider: string;
    fixtureSpeech: boolean;
    lines: LineAlignment[];
  };
}

/** A beat's place in the episode, in frames. */
interface BeatSpan {
  start: number;
  end: number;
  speech?: { start: number; end: number };
}

export async function compileEpisode(
  episode: Episode,
  speech: SpeechService,
  limits: { maxRenderSec: number },
): Promise<Compiled> {
  const spoken = await prepareSpeech(episode, speech);
  const timeline = emptyTimeline(episode, speech.provider === 'fixture');
  const world = new World(timeline);
  const audio: Compiled['audio'] = new Map();
  const alignment: LineAlignment[] = [];
  const { fps } = episode.output;
  const toSec = (frame: number) => frame / fps;
  let frame = 0;
  let lastSpeechEnd = -Infinity;

  for (const scene of episode.scenes) {
    const sceneStart = toSec(frame);
    const span = { id: scene.id, set: scene.set, lighting: scene.lighting, start: sceneStart, end: Infinity };
    timeline.scenes.push(span);
    const builder = new SceneBuilder(timeline, world, scene, sceneStart);

    for (const beat of scene.beats) {
      const line = spoken.get(beat.id);
      const at = planBeat(beat, line, frame, fps);
      if (at.speech) {
        const early = lastSpeechEnd - toSec(at.speech.start);
        if (early > 0)
          throw new Error(
            `Beat "${beat.id}": line would start ${early.toFixed(2)} s before the previous line ends`,
          );
        lastSpeechEnd = toSec(at.speech.end);
      }
      const when = beatClock(at, line, toSec, sceneStart);

      const ends = [...beat.actions]
        .sort((a, b) => when(a) - when(b))
        .map((action) => builder.addAction(action, when(action), beat.id));
      if (beat.waitForActions) at.end = Math.max(at.end, Math.ceil(Math.max(0, ...ends) * fps - 1e-6));
      if (at.end <= at.start) throw new Error(`Beat "${beat.id}" has no length`);
      if (toSec(at.end) > limits.maxRenderSec)
        throw new Error(`Episode passes MAX_RENDER_SEC (${limits.maxRenderSec} s) at beat "${beat.id}"`);

      if (line && at.speech) {
        const start = toSec(at.speech.start);
        audio.set(audioKey(beat, line), line);
        addLine(timeline, beat, line, start, sceneStart);
        alignment.push(describeLine(beat, line, start));
      }
      for (const p of beat.props) timeline.props[p.prop].states.push({ t: when(p), state: p.state });
      for (const s of beat.sfx)
        timeline.sfx.push({ id: s.id, t: when(s), gainDb: s.gainDb, source: `beat:${beat.id}` });
      timeline.shots.push({
        beatId: beat.id,
        sceneId: scene.id,
        startFrame: at.start,
        endFrame: at.end,
        start: toSec(at.start),
        end: toSec(at.end),
        camera: beat.camera satisfies CameraSpec,
      });
      frame = at.end;
    }
    span.end = toSec(frame);
    builder.addPropSounds(span.end);
  }

  finish(timeline, frame);
  checkTimeline(timeline);
  return {
    timeline,
    audio,
    alignment: {
      version: 1,
      episodeId: episode.id,
      provider: speech.provider,
      fixtureSpeech: timeline.fixtureSpeech,
      lines: alignment,
    },
  };
}

/** Synthesise every line up front, then apply authored pauses and interruptions. Keyed by beat. */
async function prepareSpeech(episode: Episode, speech: SpeechService): Promise<Map<string, PreparedLine>> {
  for (const c of episode.cast)
    if (!speech.hasVoice(c.voice)) throw new Error(`Unknown voice "${c.voice}" for "${c.id}"`);
  const voiceOf = new Map(episode.cast.map((c) => [c.id, c.voice]));
  const lines = new Map<string, PreparedLine>();
  for (const { id, dialogue } of episode.scenes.flatMap((s) => s.beats)) {
    if (!dialogue) continue;
    const take = await speech.line(voiceOf.get(dialogue.speaker)!, dialogue.text, dialogue.delivery);
    const paused = applyPauses(take, dialogue.pauses);
    lines.set(id, dialogue.cutOff ? applyCutOff(paused, dialogue.cutOff) : paused);
  }
  return lines;
}

function emptyTimeline(episode: Episode, fixtureSpeech: boolean): Timeline {
  const { fps, width, height } = episode.output;
  return {
    version: 1,
    episodeId: episode.id,
    title: episode.title,
    seed: episode.seed,
    style: episode.style,
    fps,
    width,
    height,
    totalFrames: 0,
    durationSec: 0,
    sampleRate: SAMPLE_RATE,
    totalSamples: 0,
    captionStyle: episode.captions,
    cast: episode.cast,
    scenes: [],
    shots: [],
    actors: Object.fromEntries(episode.cast.map((c) => [c.id, emptyTracks()])),
    props: {},
    lines: [],
    captions: [],
    sfx: [],
    fixtureSpeech,
  };
}

/** A silent beat lasts `holdSec`; a spoken one lasts as long as its line plus the authored gaps. */
function planBeat(beat: Beat, line: PreparedLine | undefined, start: number, fps: number): BeatSpan {
  const frames = (seconds: number) => Math.round(seconds * fps);
  const { dialogue, holdSec } = beat;
  if (!line || !dialogue) return { start, end: start + frames(holdSec) };
  const speechStart = Math.max(start + frames(dialogue.leadSec) - frames(dialogue.preLapSec), 0);
  const speechEnd = speechStart + Math.ceil((line.samples.length / SAMPLE_RATE) * fps);
  return {
    start,
    end: speechEnd + frames(dialogue.pauseAfterSec) + frames(holdSec),
    speech: { start: speechStart, end: speechEnd },
  };
}

/**
 * Resolves authored times such as `dialogue.end` or `word:sixth` to episode seconds. It reads the live span, so
 * once `waitForActions` has extended a beat, its props and sounds see the new `beat.end`.
 */
function beatClock(
  at: Readonly<BeatSpan>,
  line: PreparedLine | undefined,
  toSec: (frame: number) => number,
  sceneStart: number,
) {
  const base = (reference: string): number => {
    if (reference === 'beat.start') return toSec(at.start);
    if (reference === 'beat.end') return toSec(at.end);
    if (reference === 'dialogue.start') return toSec(at.speech!.start);
    if (reference === 'dialogue.end') return toSec(at.speech!.end);
    const word = bareWord(reference.slice('word:'.length));
    return toSec(at.speech!.start) + line!.words.find((w) => bareWord(w.text) === word)!.start;
  };
  return (x: { at: string; offsetSec: number }) => Math.max(sceneStart, base(x.at) + x.offsetSec);
}

const audioKey = (beat: Beat, line: PreparedLine) => `${beat.id}-${line.key}`;

/** Place a line: its words, the speaker's mouth shapes, and the emotion it is delivered with. */
function addLine(timeline: Timeline, beat: Beat, line: PreparedLine, start: number, sceneStart: number) {
  const dialogue = beat.dialogue!;
  const speaker: ActorTracks = timeline.actors[dialogue.speaker];
  const stressed = new Set(dialogue.emphasis.map(bareWord));
  const words = line.words.map((w) => ({
    text: w.text,
    start: start + w.start,
    end: start + w.end,
    emphasis: stressed.has(bareWord(w.text)),
  }));
  timeline.lines.push({
    id: beat.id,
    beatId: beat.id,
    speaker: dialogue.speaker,
    text: line.words.map((w) => w.text).join(' '),
    start,
    end: start + line.samples.length / SAMPLE_RATE,
    words,
    audioKey: audioKey(beat, line),
  });
  const loud = Math.max(1e-3, loudLevel(line.samples));
  for (const cue of line.cues)
    speaker.mouth.push({
      start: start + cue.start,
      end: start + cue.end,
      viseme: cue.viseme,
      amp: cueLevel(line.samples, cue.start, cue.end, loud),
    });
  speaker.words.push(...words.map(({ start, end, emphasis }) => ({ start, end, emphasis })));
  // The face changes just before the first word.
  speaker.emotions.push({
    t: Math.max(sceneStart, start - 0.12),
    emotion: dialogue.emotion,
    intensity: dialogue.intensity,
  });
}

const describeLine = (beat: Beat, line: PreparedLine, start: number): LineAlignment => ({
  beat: beat.id,
  speaker: beat.dialogue!.speaker,
  text: beat.dialogue!.text,
  voice: line.voice,
  speechKey: line.key,
  timingSource: line.timingSource,
  lipSource: line.lipSource,
  startSec: start,
  durationSec: line.samples.length / SAMPLE_RATE,
  words: line.words,
  visemes: line.cues,
});

/** Fix the length, sort every track, and add blinks and captions, which depend on the finished timing. */
function finish(timeline: Timeline, totalFrames: number) {
  timeline.totalFrames = totalFrames;
  timeline.durationSec = totalFrames / timeline.fps;
  timeline.totalSamples = Math.round(timeline.durationSec * SAMPLE_RATE);
  const byT = (a: { t: number }, b: { t: number }) => a.t - b.t;
  const byStart = (a: { start: number }, b: { start: number }) => a.start - b.start;
  for (const [id, tracks] of Object.entries(timeline.actors)) {
    for (const track of [tracks.emotions, tracks.gaze, tracks.holds]) track.sort(byT);
    for (const track of [tracks.clips, tracks.mouth, tracks.words, tracks.freezes]) track.sort(byStart);
    addNaturalBlinks(tracks, seedFrom(timeline.seed, id, 'blink'), timeline.durationSec);
  }
  for (const prop of Object.values(timeline.props)) {
    prop.states.sort(byT);
    prop.keys.sort(byT);
  }
  timeline.sfx.sort(byT);
  timeline.captions = timeline.lines.flatMap((line, i) =>
    captionLine(line, timeline.lines[i + 1]?.words[0].start ?? timeline.durationSec),
  );
}

/** Blink every 2.2 to 5 s, but never during a freeze or next to an authored blink. */
function addNaturalBlinks(tracks: ActorTracks, seed: number, durationSec: number) {
  const authored = [...tracks.blinks];
  let t = 0.8 + hashNoise(seed, 0) * 1.6;
  for (let i = 1; t < durationSec; i++) {
    const now = t;
    const frozen = tracks.freezes.some((f) => now > f.start - 0.2 && now < f.end);
    if (!frozen && !authored.some((b) => Math.abs(b - now) < 0.6)) tracks.blinks.push(now);
    t += 2.2 + hashNoise(seed, i) * 2.8;
  }
  tracks.blinks.sort((a, b) => a - b);
}
