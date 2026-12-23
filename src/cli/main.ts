import { existsSync } from 'node:fs';
/** Shared entry: load .env, run, and turn errors into one readable message and a non-zero exit. */
export async function main(f: () => Promise<void>): Promise<void> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  try {
    await f();
  } catch (e) {
    console.error(`\nError: ${(e as Error).message}`);
    if (process.env.DEBUG) console.error(e);
    process.exitCode = 1;
  }
}
