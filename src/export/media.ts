import type { Timeline } from '../schema/timeline.ts';
import { MAX_TRUE_PEAK, measureLoudness, TARGET_LUFS } from './audio.ts';
import { run } from './ffmpeg.ts';

export interface Check {
  name: string;
  ok: boolean;
  detail: string;
}

/** ffprobe plus a full decode, so a truncated or corrupt file cannot pass. */
export async function checkMedia(
  path: string,
  tl: Timeline,
  size: { width: number; height: number },
): Promise<Check[]> {
  const { stdout } = await run('ffprobe', [
    '-v',
    'error',
    '-count_frames',
    '-show_entries',
    'stream=codec_type,codec_name,profile,width,height,pix_fmt,r_frame_rate,nb_read_frames,duration,sample_rate:format=duration',
    '-of',
    'json',
    path,
  ]);
  const j = JSON.parse(stdout) as {
    streams: Record<string, string | number>[];
    format: { duration: string };
  };
  const v = j.streams.find((s) => s.codec_type === 'video');
  const a = j.streams.find((s) => s.codec_type === 'audio');
  const out: Check[] = [];
  const add = (name: string, ok: boolean, detail: string) => out.push({ name, ok, detail });
  add('video stream', v?.codec_name === 'h264' && v.pix_fmt === 'yuv420p', `${v?.codec_name} ${v?.pix_fmt}`);
  add('dimensions', v?.width === size.width && v.height === size.height, `${v?.width}x${v?.height}`);
  add('frame rate', v?.r_frame_rate === `${tl.fps}/1`, String(v?.r_frame_rate));
  add(
    'frame count',
    Number(v?.nb_read_frames) === tl.totalFrames,
    `${v?.nb_read_frames} of ${tl.totalFrames}`,
  );
  add(
    'audio stream',
    a?.codec_name === 'aac' && Number(a.sample_rate) === 48000,
    `${a?.codec_name} ${a?.sample_rate}`,
  );
  // AAC works in 1024-sample packets, so allow one packet of padding on top of one video frame.
  const diff = Math.abs(Number(v?.duration) - Number(a?.duration));
  add('audio/video length', diff <= 1 / tl.fps + 1024 / 48000, `${(diff * 1000).toFixed(1)} ms apart`);
  const dec = await run('ffmpeg', ['-v', 'error', '-xerror', '-i', path, '-f', 'null', '-']);
  add('decodes to the end', dec.stderr.trim() === '', dec.stderr.trim() || 'clean');
  const l = await measureLoudness(path);
  add('loudness', Math.abs(l.integratedLufs - TARGET_LUFS) <= 1, `${l.integratedLufs} LUFS`);
  add('true peak', l.truePeakDb <= MAX_TRUE_PEAK, `${l.truePeakDb} dBTP`);
  return out;
}
