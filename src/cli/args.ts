/** Small typed option parser: `--name value`, `--name=value` or `--flag`. Unknown options are errors. */
export type OptionKinds = Record<string, 'string' | 'flag'>;
export type Options<K extends OptionKinds> = {
  [N in keyof K]?: K[N] extends 'flag' ? true : string;
};

export function parseArgs<const K extends OptionKinds>(argv: string[], kinds: K): Options<K> {
  const out: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const [, name, inline] = /^--([a-z-]+)(?:=(.*))?$/.exec(argv[i]) ?? [];
    if (!name || !Object.hasOwn(kinds, name)) {
      const known = Object.keys(kinds).map((k) => `--${k}`);
      throw new Error(`Unknown option "${argv[i]}". Options: ${known.join(', ')}`);
    }
    if (kinds[name] === 'flag') {
      out[name] = true;
      continue;
    }
    const value = inline ?? argv[++i];
    if (value === undefined || value.startsWith('--')) throw new Error(`--${name} needs a value`);
    out[name] = value;
  }
  return out as Options<K>;
}

/** Check that a value is one of a fixed list. */
export function oneOf<const T extends string>(what: string, value: string, known: readonly T[]): T {
  if (!(known as readonly string[]).includes(value))
    throw new Error(`Unknown ${what} "${value}". Known: ${known.join(', ')}`);
  return value as T;
}
