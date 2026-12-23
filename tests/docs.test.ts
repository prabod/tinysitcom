import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ACTIONS } from '../src/actions/index.ts';
import { compile } from './helpers.ts';

const GUIDE = 'skills/tinysitcom/references/episode-format.md';
const pages = [
  'README.md',
  'AGENTS.md',
  'CONTRIBUTING.md',
  'THIRD_PARTY.md',
  'skills/tinysitcom/SKILL.md',
  GUIDE,
].concat(
  readdirSync('docs')
    .filter((f) => f.endsWith('.md'))
    .map((f) => join('docs', f)),
);

describe('documentation', () => {
  it.each(pages)('%s has no broken local links', (page) => {
    for (const [, link] of readFileSync(page, 'utf8').matchAll(/\]\(([^)#\s]+)[^)]*\)/g))
      if (!/^https?:/.test(link)) expect(existsSync(join(dirname(page), link)), link).toBe(true);
  });
  it('the format guide has a working example and lists every action', async () => {
    const guide = readFileSync(GUIDE, 'utf8');
    const example = JSON.parse(/```json\n([\s\S]*?)```/.exec(guide)![1]);
    expect((await compile(example)).timeline.shots).toHaveLength(3);
    for (const name of ACTIONS.keys()) expect(guide).toContain(`\`${name}\``);
  });
  it('the skill has the metadata agents look for', () => {
    const [, head] = readFileSync('skills/tinysitcom/SKILL.md', 'utf8').split('---\n');
    expect(head).toMatch(/^name: tinysitcom$/m);
    expect(/^description: (.+)$/m.exec(head)![1].length).toBeLessThan(1024);
  });
});
