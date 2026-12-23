import { spawn } from 'node:child_process';
import { join } from 'node:path';

export function run(cmd: string, args: string[]): Promise<{ stdout: string; stderr: string }> {
  return new Promise((ok, fail) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    p.stdout.on('data', (d) => (stdout += d));
    p.stderr.on('data', (d) => (stderr += d));
    p.on('error', (e) =>
      fail(
        new Error(
          (e as NodeJS.ErrnoException).code === 'ENOENT'
            ? `${cmd} is not installed or not on PATH`
            : e.message,
        ),
      ),
    );
    p.on('close', (code) =>
      code === 0
        ? ok({ stdout, stderr })
        : fail(new Error(`${cmd} exited with ${code}:\n${stderr.split('\n').slice(-12).join('\n')}`)),
    );
  });
}

export async function encode(o: {
  framesDir: string;
  fps: number;
  frames: number;
  audio?: string;
  out: string;
  draft: boolean;
}): Promise<void> {
  const seconds = String(o.frames / o.fps);
  await run('ffmpeg', [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    '-framerate',
    String(o.fps),
    '-start_number',
    '0',
    '-i',
    join(o.framesDir, '%06d.png'),
    ...(o.audio ? ['-i', o.audio] : []),
    '-frames:v',
    String(o.frames),
    '-map',
    '0:v:0',
    ...(o.audio ? ['-map', '1:a:0', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2'] : []),
    '-vf',
    'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-c:v',
    'libx264',
    '-profile:v',
    'high',
    '-preset',
    o.draft ? 'veryfast' : 'slow',
    '-crf',
    o.draft ? '22' : '16',
    '-tune',
    'animation',
    '-colorspace',
    'bt709',
    '-color_primaries',
    'bt709',
    '-color_trc',
    'bt709',
    '-g',
    String(o.fps * 2),
    '-t',
    seconds,
    '-movflags',
    '+faststart',
    o.out,
  ]);
}
