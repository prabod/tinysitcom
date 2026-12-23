import type { Show } from '../schema/assets.ts';
import { type Episode, parseEpisode } from '../schema/episode.ts';
import type { JobBudget } from '../util/budget.ts';
import { systemPrompt } from './prompt.ts';

export interface LlmConfig {
  baseUrl: string;
  model: string;
  apiKey?: string;
  usdPerRequest: number;
  paid: boolean;
}
export function llmFrom(env: NodeJS.ProcessEnv): LlmConfig {
  if (!env.LLM_BASE_URL || !env.LLM_MODEL)
    throw new Error('Set LLM_BASE_URL (an OpenAI-compatible endpoint) and LLM_MODEL to use the director');
  const local = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(env.LLM_BASE_URL);
  const usd = Number(env.LLM_USD_PER_REQUEST ?? 0);
  if (!local && !(usd > 0))
    throw new Error('Set LLM_USD_PER_REQUEST to an upper bound for one call so spend can be limited');
  return {
    baseUrl: env.LLM_BASE_URL.replace(/\/$/, ''),
    model: env.LLM_MODEL,
    apiKey: env.LLM_API_KEY,
    usdPerRequest: usd,
    paid: !local,
  };
}

/** Ask for a plan, validate it, and hand any errors back for another try. Output is data: nothing in it is executed. */
export async function direct(
  idea: string,
  o: {
    show: Show;
    llm: LlmConfig;
    budget: JobBudget;
    attempts?: number;
    verify?: (e: Episode) => Promise<void>;
    log?: (s: string) => void;
    review?: string;
  },
): Promise<Episode> {
  const messages = [
    { role: 'system', content: systemPrompt(o.show) },
    {
      role: 'user',
      content: `Idea: ${idea}${o.review ? `\n\nRevise this plan using the notes:\n${o.review}` : ''}`,
    },
  ];
  let problem = '';
  for (let i = 0; i < (o.attempts ?? 3); i++) {
    o.budget.charge('Director LLM', o.llm.paid, o.llm.usdPerRequest);
    const res = await fetch(`${o.llm.baseUrl}/chat/completions`, {
      method: 'POST',
      signal: AbortSignal.timeout(180_000),
      headers: {
        'content-type': 'application/json',
        ...(o.llm.apiKey ? { authorization: `Bearer ${o.llm.apiKey}` } : {}),
      },
      body: JSON.stringify({ model: o.llm.model, messages, response_format: { type: 'json_object' } }),
    });
    if (!res.ok)
      throw new Error(`Director endpoint returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const text =
      ((await res.json()) as { choices?: { message?: { content?: string } }[] }).choices?.[0]?.message
        ?.content ?? '';
    try {
      const episode = parseEpisode(JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)));
      await o.verify?.(episode);
      return episode;
    } catch (e) {
      problem = (e as Error).message;
      o.log?.(`attempt ${i + 1} rejected: ${problem.split('\n').slice(0, 4).join(' ')}`);
      messages.push(
        { role: 'assistant', content: text },
        { role: 'user', content: `That plan was rejected:\n${problem}\nReturn the full corrected JSON.` },
      );
    }
  }
  throw new Error(`No valid plan after ${o.attempts ?? 3} attempts. Last problem:\n${problem}`);
}
