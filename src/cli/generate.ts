import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { compileEpisode } from '../compiler/compile.ts';
import { direct, llmFrom } from '../director/director.ts';
import { loadShow } from '../director/shows.ts';
import type { Episode } from '../schema/episode.ts';
import { SpeechService } from '../speech/service.ts';
import { JobBudget, limitsFrom } from '../util/budget.ts';
import { parseArgs } from './args.ts';
import { main } from './main.ts';

await main(async () => {
  const args = parseArgs(process.argv.slice(2), {
    idea: 'string',
    show: 'string',
    out: 'string',
    revise: 'string',
    notes: 'string',
    force: 'flag',
  });
  if (!args.idea || !args.out)
    throw new Error(
      'Usage: npm run generate -- --idea "A wombat guards the biscuit tin" --out episodes/new.json [--show smoko] [--revise plan.json --notes "..."]',
    );
  if (existsSync(args.out) && !args.force) throw new Error(`${args.out} exists. Pass --force to replace it.`);
  const budget = new JobBudget(limitsFrom(process.env));
  const log = (message: string) => console.log(`[director] ${message}`);

  // A dry compile with fixture speech catches unreachable props, clashing moves and bad timing for free.
  const verify = async (episode: Episode) => {
    const free = new JobBudget({ ...budget.limits, maxProviderRequests: 100 });
    await compileEpisode(episode, new SpeechService({ provider: 'fixture', budget: free }), budget.limits);
  };
  const review = args.revise
    ? `${readFileSync(args.revise, 'utf8')}\nNotes: ${args.notes ?? 'improve clarity and timing'}`
    : undefined;
  const episode = await direct(args.idea, {
    show: loadShow(args.show ?? 'smoko'),
    llm: llmFrom(process.env),
    budget,
    verify,
    log,
    review,
  });
  writeFileSync(args.out, `${JSON.stringify(episode, null, 2)}\n`);
  const beats = episode.scenes.flatMap((s) => s.beats).length;
  log(`wrote ${args.out}: "${episode.title}", ${beats} beats, est. spend $${budget.spendUsd.toFixed(3)}`);
  log(`review it, then: npm run render -- --episode ${args.out} --preset draft`);
});
