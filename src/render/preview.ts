import fontUrl from '../../assets/fonts/LilitaOne.woff2?url';
import type { Timeline } from '../schema/timeline.ts';
import { Stage } from './stage.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const seek = $<HTMLInputElement>('seek');
const play = $<HTMLButtonElement>('play');
const audio = new Audio();
let tl: Timeline;
let stage: Stage;
let frame = 0;
const show = (n: number) => {
  frame = Math.max(0, Math.min(tl.totalFrames - 1, n));
  stage.renderFrame(frame);
  seek.value = String(frame);
  $('at').textContent = `${(frame / tl.fps).toFixed(2)} s · ${frame}`;
  const s = tl.shots.findIndex((x) => frame < x.endFrame);
  document
    .querySelectorAll('#shots button')
    .forEach((b, i) => b.setAttribute('aria-current', String(i === s)));
};
const jump = (n: number) => {
  audio.currentTime = Math.max(0, n) / tl.fps;
  show(n);
};
// The audio clock leads; the picture draws whichever frame it has reached.
const tick = () => {
  if (audio.paused) return;
  const n = Math.floor(audio.currentTime * tl.fps);
  if (n !== frame) show(n);
  requestAnimationFrame(tick);
};
play.onclick = () => (audio.paused ? void audio.play() : audio.pause());
audio.onplay = () => {
  play.textContent = 'Pause';
  requestAnimationFrame(tick);
};
audio.onpause = () => (play.textContent = 'Play');
seek.oninput = () => jump(Number(seek.value));
$('back').onclick = () => {
  audio.pause();
  jump(frame - 1);
};
$('fwd').onclick = () => {
  audio.pause();
  jump(frame + 1);
};
$('reload').onclick = async () => {
  $('msg').textContent = 'Compiling…';
  const r = await fetch('/api/compile', { method: 'POST' });
  if (r.ok) location.reload();
  else $('msg').textContent = await r.text();
};
document.onkeydown = (e) => {
  if (e.target instanceof HTMLButtonElement) return;
  if (e.key === ' ') {
    e.preventDefault();
    play.click();
  } else if (e.target !== seek && e.key === 'ArrowLeft') $('back').click();
  else if (e.target !== seek && e.key === 'ArrowRight') $('fwd').click();
};

try {
  tl = await (await fetch('/api/timeline')).json();
  await Stage.loadFonts(fontUrl);
  stage = new Stage($<HTMLCanvasElement>('out'), tl, 540, 960);
  audio.src = '/api/mix.wav';
  seek.max = String(tl.totalFrames - 1);
  $('title').textContent = tl.title;
  $('info').textContent =
    `${tl.durationSec.toFixed(1)} s, ${tl.totalFrames} frames${tl.fixtureSpeech ? ', fixture speech' : ''}`;
  for (const s of tl.shots) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.textContent = `${s.start.toFixed(2)}  ${s.beatId} (${s.camera.preset})`;
    b.onclick = () => jump(s.startFrame);
    li.append(b);
    $('shots').append(li);
  }
  show(0);
} catch (e) {
  $('title').textContent = 'Preview could not start';
  $('msg').textContent = (e as Error).message;
}
