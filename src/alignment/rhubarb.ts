import { Rhubarb } from 'rhubarb-lip-sync-wasm';
import { resample } from '../audio/wav.ts';

export interface RhubarbCue {
  start: number;
  end: number;
  value: string;
}

/** Rhubarb Lip Sync (WASM build, so no platform binary): audio + dialogue text -> mouth shapes A-H, X. */
export async function rhubarbCues(samples48k: Float32Array, dialogText: string): Promise<RhubarbCue[]> {
  const s16 = resample(samples48k, 1 / 3);
  const pcm = Buffer.alloc(s16.length * 2);
  s16.forEach((s, i) => pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), i * 2));
  const { mouthCues } = await Rhubarb.getLipSync(pcm as Buffer<ArrayBuffer>, { dialogText });
  if (!mouthCues?.length) throw new Error('Rhubarb returned no mouth cues');
  return mouthCues.map(({ start, end, value }) => ({ start: Number(start), end: Number(end), value }));
}
