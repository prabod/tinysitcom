export interface Limits {
  maxRenderSec: number;
  maxProviderRequests: number;
  maxSpendUsd: number;
  jobTimeoutSec: number;
  allowPaid: boolean;
}

const num = (env: NodeJS.ProcessEnv, key: string, fallback: number) => {
  if (env[key] === undefined || env[key] === '') return fallback;
  const n = Number(env[key]);
  if (!Number.isFinite(n) || n < 0)
    throw new Error(`${key} must be a non-negative number, got "${env[key]}"`);
  return n;
};
export const limitsFrom = (env: NodeJS.ProcessEnv): Limits => ({
  maxRenderSec: num(env, 'MAX_RENDER_SEC', 60),
  maxProviderRequests: num(env, 'MAX_PROVIDER_REQUESTS', 40),
  maxSpendUsd: num(env, 'MAX_SPEND_USD', 0),
  jobTimeoutSec: num(env, 'JOB_TIMEOUT_SEC', 1800),
  allowPaid: env.ALLOW_PAID_PROVIDERS === '1',
});

/** Per-job guard. Every provider call is charged before it is made. */
export class JobBudget {
  readonly limits: Limits;
  readonly deadline: number;
  requests = 0;
  spendUsd = 0;
  constructor(limits: Limits) {
    this.limits = limits;
    this.deadline = Date.now() + limits.jobTimeoutSec * 1000;
  }
  charge(what: string, paid: boolean, usd: number) {
    if (paid && !this.limits.allowPaid)
      throw new Error(
        `${what} is a paid service. Set ALLOW_PAID_PROVIDERS=1 and MAX_SPEND_USD to authorise it.`,
      );
    if (this.requests + 1 > this.limits.maxProviderRequests)
      throw new Error(`Provider request limit reached (${this.limits.maxProviderRequests})`);
    if (this.spendUsd + usd > this.limits.maxSpendUsd + 1e-12)
      throw new Error(
        `${what} would bring spend to $${(this.spendUsd + usd).toFixed(4)}, above MAX_SPEND_USD=$${this.limits.maxSpendUsd}`,
      );
    this.requests++;
    this.spendUsd += usd;
  }
}
