/** Minimal mono WAV I/O and resampling. 48 kHz is the project master rate. */
export const SAMPLE_RATE = 48000;

export function encodeWav(samples: Float32Array, sampleRate = SAMPLE_RATE): Buffer {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + samples.length * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sampleRate, 24);
  b.writeUInt32LE(sampleRate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) {
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  }
  return b;
}

export function decodeWav(b: Buffer): { samples: Float32Array; sampleRate: number } {
  if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WAVE')
    throw new Error('Not a RIFF/WAVE file');
  let off = 12;
  let channels = 0;
  let sampleRate = 0;
  let bits = 0;
  let format = 0;
  while (off + 8 <= b.length) {
    const id = b.toString('latin1', off, off + 4);
    const size = b.readUInt32LE(off + 4);
    const at = off + 8;
    if (id === 'fmt ') {
      format = b.readUInt16LE(at);
      channels = b.readUInt16LE(at + 2);
      sampleRate = b.readUInt32LE(at + 4);
      bits = b.readUInt16LE(at + 14);
    } else if (id === 'data') {
      if (format !== 1 || bits !== 16 || channels < 1)
        throw new Error(`Unsupported WAV: format ${format}, ${bits} bit, ${channels} ch (need 16-bit PCM)`);
      const n = Math.floor(Math.min(size, b.length - at) / (2 * channels));
      const samples = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let c = 0; c < channels; c++) s += b.readInt16LE(at + (i * channels + c) * 2);
        samples[i] = s / channels / 32768;
      }
      return { samples, sampleRate };
    }
    off = at + size + (size & 1);
  }
  throw new Error('WAV has no data chunk');
}

/**
 * Windowed-sinc resampler. `ratio` = output length / input length, so ratio 2 turns 24 kHz into 48 kHz,
 * and a ratio below that also raises pitch (used for the character voice shift).
 */
export function resample(input: Float32Array, ratio: number): Float32Array {
  const n = Math.round(input.length * ratio);
  const out = new Float32Array(n);
  const cutoff = Math.min(1, ratio) * 0.97;
  const half = Math.ceil(24 / cutoff);
  for (let i = 0; i < n; i++) {
    const x = i / ratio;
    const c = Math.floor(x);
    let acc = 0;
    let norm = 0;
    for (let k = c - half + 1; k <= c + half; k++) {
      const d = x - k;
      const w = 0.5 + 0.5 * Math.cos((Math.PI * d) / half);
      const p = Math.PI * d * cutoff;
      const g = (Math.abs(p) < 1e-9 ? 1 : Math.sin(p) / p) * w;
      norm += g;
      if (k >= 0 && k < input.length) acc += input[k] * g;
    }
    out[i] = acc / norm;
  }
  return out;
}
