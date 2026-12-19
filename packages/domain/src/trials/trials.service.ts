import { execFile } from 'node:child_process';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import type { Actor } from '@hodor/core';
import type { TrialView } from '@app/shared/modelTrial/trialView.js';
import { modelOptionService } from '../modelOption/modelOption.service.js';
import { modelTrialService } from '../modelTrial/modelTrial.service.js';
import { instructions, question, readAnswer, SCHEMA } from '../threads/generalLine.js';
import { GENERAL_LINE_CASES } from './generalLineCases.js';
import { mark, summarise } from './trials.js';

// Compares models at being Mycroft's own agent: each is given the same lines,
// with the same instructions the general line uses, and every answer is kept
// with whether it was right, how long it took and what it used. Nothing here
// changes which model Mycroft runs on; it only puts the comparison on record.

const run = promisify(execFile);
const SUITE = 'general_line';

// PLACEHOLDER, not measured: how long one answer may take before it is given
// up on. Longer than the general line's own cap, so a slow model is recorded
// as slow rather than as silent. Replace from the durations these runs record.
const ANSWER_TIMEOUT_MS = 120_000;

type Option = NonNullable<Awaited<ReturnType<typeof modelOptionService.findByName>>>;
interface Asked {
  answer: unknown;
  tokensIn: number | null;
  tokensOut: number | null;
  costMicros: number | null;
}
const num = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/** A Claude Code model, asked the way the general line asks: print mode, no tools, a set answer shape. */
async function askClaude(option: Option, user: string): Promise<Asked> {
  const { stdout } = await run(
    'claude',
    [
      '-p',
      user,
      '--model',
      option.modelRef,
      '--tools',
      '',
      '--strict-mcp-config',
      '--no-session-persistence',
      '--setting-sources',
      '',
      '--system-prompt',
      instructions,
      '--output-format',
      'json',
      '--json-schema',
      JSON.stringify(SCHEMA),
    ],
    { cwd: tmpdir(), timeout: ANSWER_TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024 },
  );
  const body = JSON.parse(stdout) as {
    structured_output?: unknown;
    total_cost_usd?: unknown;
    usage?: Record<string, unknown>;
  };
  const usage = body.usage ?? {};
  const read = ['input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens'].map(
    (key) => num(usage[key]),
  );
  const cost = num(body.total_cost_usd);
  return {
    answer: body.structured_output,
    // Everything the model was sent, fresh or re-read; null when none of it was reported.
    tokensIn: read.every((n) => n === null)
      ? null
      : read.reduce<number>((sum, n) => sum + (n ?? 0), 0),
    tokensOut: num(usage['output_tokens']),
    costMicros: cost === null ? null : Math.round(cost * 1_000_000),
  };
}

/** A model served over the chat API, asked for the same answer as one JSON object. */
async function askChat(option: Option, user: string): Promise<Asked> {
  if (!option.endpoint) throw new Error(`The model "${option.name}" has no endpoint.`);
  const response = await fetch(`${option.endpoint.replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: option.modelRef,
      messages: [
        {
          role: 'system',
          content: `${instructions}\nYour whole answer is one JSON object and nothing else, of this shape: ${JSON.stringify(SCHEMA)}`,
        },
        { role: 'user', content: user },
      ],
    }),
    signal: AbortSignal.timeout(ANSWER_TIMEOUT_MS),
  });
  if (!response.ok)
    throw new Error(
      `The model answered ${response.status}: ${(await response.text()).slice(0, 300)}`,
    );
  const body = (await response.json()) as {
    choices?: { message?: { content?: string | null } }[];
    usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
  };
  const text = body.choices?.[0]?.message?.content ?? '';
  // The object itself, whatever was put around it.
  const object = /\{[\s\S]*\}/.exec(text)?.[0];
  let answer: unknown;
  try {
    answer = object ? JSON.parse(object) : undefined;
  } catch {
    answer = undefined;
  }
  if (answer === undefined) throw new Error(`No JSON object in its answer: ${text.slice(0, 200)}`);
  return {
    answer,
    tokensIn: num(body.usage?.prompt_tokens),
    tokensOut: num(body.usage?.completion_tokens),
    // A model run on this machine is not priced.
    costMicros: null,
  };
}

const expectedOf = (test: (typeof GENERAL_LINE_CASES)[number]) =>
  [
    test.kind,
    ...(test.lines ?? []),
    ...(test.says ? [`reply mentions: ${test.says.join(', ')}`] : []),
  ].join('\n');

// How many answers each run was started for, so a view can say whether one is still going.
const started = new Map<string, number>();

export const trialsService = {
  /**
   * Start a comparison and return at once: the answers are kept as they come.
   * `error` names a model that is not enabled in the catalogue.
   */
  async start(
    names: string[] | undefined,
    actor: Actor,
  ): Promise<{ run: string; models: string[]; cases: number } | { error: string }> {
    const enabled = await modelOptionService.findEnabled();
    const options = names ? enabled.filter((o) => names.includes(o.name)) : enabled;
    const unknown = (names ?? []).filter((n) => !enabled.some((o) => o.name === n));
    if (unknown.length > 0) return { error: `Not enabled in the catalogue: ${unknown.join(', ')}` };
    const id = `${SUITE}-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    started.set(id, options.length * GENERAL_LINE_CASES.length);
    // Each model works through the cases in turn; the models run side by side.
    for (const option of options)
      void (async () => {
        for (const test of GENERAL_LINE_CASES) {
          const began = Date.now();
          let asked: Asked | null = null;
          let problem: string | null = null;
          try {
            const user = question(test.input);
            asked =
              option.runtime === 'openai_compatible'
                ? await askChat(option, user)
                : await askClaude(option, user);
          } catch (error) {
            const detail = error as { stderr?: string; message?: string };
            problem = `No answer: ${(detail.stderr || detail.message || String(error)).trim().slice(0, 500)}`;
          }
          const durationMs = Date.now() - began;
          const answer = asked ? readAnswer(asked.answer, test.input.threads) : null;
          const wrong = answer ? mark(test, answer) : problem;
          await modelTrialService
            .create(
              {
                run: id,
                suite: SUITE,
                caseName: test.name,
                model: option.name,
                expected: expectedOf(test),
                got: answer ? JSON.stringify(answer) : '',
                ok: wrong === null,
                durationMs,
                tokensIn: asked?.tokensIn ?? null,
                tokensOut: asked?.tokensOut ?? null,
                costMicros: asked?.costMicros ?? null,
                error: wrong,
              },
              actor,
            )
            .catch(() => undefined);
        }
      })();
    return { run: id, models: options.map((o) => o.name), cases: GENERAL_LINE_CASES.length };
  },

  /** One comparison, the latest when none is named: a line per model, and every answer. */
  async view(runId?: string): Promise<TrialView> {
    const id = runId ?? (await modelTrialService.latestRun());
    if (!id) return { run: null, at: null, expected: 0, summaries: [], results: [] };
    const rows = await modelTrialService.findForRun(id);
    return {
      run: id,
      at: rows[0]?.createdAt ?? null,
      expected: started.get(id) ?? rows.length,
      summaries: summarise(
        rows.map((r) => ({
          model: r.model,
          ok: r.ok,
          durationMs: r.durationMs,
          tokensIn: r.tokensIn,
          tokensOut: r.tokensOut,
          costMicros: r.costMicros,
          // Only a call that did not come back, not a wrong answer.
          error: r.got === '' ? r.error : null,
        })),
      ),
      results: rows.map((r) => ({
        caseName: r.caseName,
        model: r.model,
        ok: r.ok,
        expected: r.expected,
        got: r.got,
        error: r.error,
        durationMs: r.durationMs,
      })),
    };
  },
};
