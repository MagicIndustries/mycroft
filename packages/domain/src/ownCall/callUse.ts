// What Claude Code's print mode says about one call, read from the JSON it
// prints. Pure, so the reading can be tested without making a call.

export interface CallUse {
  /** Tokens sent that were neither written to nor read from the cache. */
  input: number;
  cacheWrite: number;
  cacheRead: number;
  output: number;
  /** What the call cost at list price, in millionths of a US dollar; null when not reported. */
  costMicros: number | null;
}

export const NO_USE: CallUse = {
  input: 0,
  cacheWrite: 0,
  cacheRead: 0,
  output: 0,
  costMicros: null,
};

const num = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

export interface CallRead {
  /** The answer in the shape that was asked for; undefined when the model gave none. */
  answer: unknown;
  use: CallUse;
  /** Whether any token count was reported at all. */
  counted: boolean;
}

export function readCall(stdout: string): CallRead {
  const body = JSON.parse(stdout) as {
    structured_output?: unknown;
    total_cost_usd?: unknown;
    usage?: Record<string, unknown>;
  };
  const usage = body.usage ?? {};
  const read = [
    'input_tokens',
    'cache_creation_input_tokens',
    'cache_read_input_tokens',
    'output_tokens',
  ].map((key) => num(usage[key]));
  const cost = num(body.total_cost_usd);
  return {
    answer: body.structured_output,
    use: {
      input: read[0] ?? 0,
      cacheWrite: read[1] ?? 0,
      cacheRead: read[2] ?? 0,
      output: read[3] ?? 0,
      costMicros: cost === null ? null : Math.round(cost * 1_000_000),
    },
    counted: read.some((n) => n !== null),
  };
}
