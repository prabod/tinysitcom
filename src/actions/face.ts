/** Eyes and expression. These write directly to their own tracks, so they need no body clip. */
import { z } from 'zod';
import { EMOTIONS } from '../animation/emotions.ts';
import { id } from '../schema/fields.ts';
import { defineAction } from './define.ts';

export const lookAt = defineAction({
  name: 'look_at',
  summary: 'Move the eyes, then the head, to a target.',
  fields: { target: id },
  refs: { target: 'target' },
  compile(action, ctx) {
    ctx.tracks.gaze.push({ t: ctx.start, target: action.target });
    return ctx.start + 0.35;
  },
});

export const expression = defineAction({
  name: 'expression',
  summary: 'Change facial emotion.',
  fields: { emotion: z.enum(EMOTIONS) },
  compile(action, ctx) {
    ctx.tracks.emotions.push({ t: ctx.start, emotion: action.emotion, intensity: action.intensity });
    return ctx.start + 0.25;
  },
});

export const blink = defineAction({
  name: 'blink',
  summary: 'Blink once at an exact moment. Natural blinks are added anyway.',
  fields: {},
  compile(_, ctx) {
    ctx.tracks.blinks.push(ctx.start);
    return ctx.start + 0.17;
  },
});
