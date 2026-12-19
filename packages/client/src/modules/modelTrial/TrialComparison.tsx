import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import type { TrialView } from '@app/shared/modelTrial/trialView.js';
import { cn } from '../../lib/utils.js';
import { modelTrialApi } from './modelTrial.api.js';

// Models compared at being Mycroft's own agent: the same lines put to each.
// The first table is the answer to "which should it run on": how many each got
// right, how fast, and what it used. The second shows every case, so a wrong
// answer can be read and the marking itself can be checked.

const KEY = ['modelTrials', 'comparison'] as const;

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
const count = (n: number | null) => (n === null ? 'not reported' : n.toLocaleString('en-GB'));
const dollars = (micros: number | null) =>
  micros === null ? 'not priced' : `$${(micros / 1_000_000).toFixed(4)}`;

export function TrialComparison() {
  const queryClient = useQueryClient();
  const view = modelTrialApi.view.useQuery({
    queryKey: [...KEY],
    queryData: { query: {} },
    // While a run is still coming in, look again. The interval is only how
    // often the page redraws.
    refetchInterval: (query) => {
      const body = query.state.data?.status === 200 ? (query.state.data.body as TrialView) : null;
      return body && body.results.length < body.expected ? 3000 : false;
    },
  });
  const start = modelTrialApi.run.useMutation({
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: [...KEY] }),
  });
  const body = view.data?.status === 200 ? (view.data.body as TrialView) : null;
  const models = body ? body.summaries.map((s) => s.model) : [];
  const cases = body ? [...new Set(body.results.map((r) => r.caseName))] : [];
  const running = body !== null && body.results.length < body.expected;

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">Model comparison</h1>
          <p className="text-sm text-muted-foreground">
            The same lines, typed with no thread in focus, put to each model as Mycroft's own agent.
            The lines were written by hand to cover each kind of answer; they are not yet taken from
            real use.{' '}
            {body?.run
              ? `Latest run: ${body.at ? new Date(body.at).toLocaleString() : body.run}${running ? `, still running (${body.results.length} of ${body.expected} answers in)` : ''}.`
              : 'Nothing has been run yet.'}
          </p>
        </div>
        <button
          type="button"
          className="rounded border px-3 py-1.5 text-sm hover:bg-accent disabled:opacity-50"
          disabled={start.isPending || running}
          onClick={() => start.mutate({ body: {} })}
        >
          {running ? 'Running…' : 'Run on every enabled model'}
        </button>
        <Link to="/modelTrials/records" className="text-sm underline">
          Every answer on record
        </Link>
      </header>

      {body && body.summaries.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full max-w-4xl text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-1 pr-4 font-normal">Model</th>
                <th className="py-1 pr-4 font-normal">Right</th>
                <th className="py-1 pr-4 font-normal">No answer</th>
                <th className="py-1 pr-4 font-normal">Median time</th>
                <th className="py-1 pr-4 font-normal">Tokens read</th>
                <th className="py-1 pr-4 font-normal">Tokens written</th>
                <th className="py-1 pr-4 font-normal">Cost of the run</th>
              </tr>
            </thead>
            <tbody>
              {body.summaries.map((s) => (
                <tr key={s.model} className="border-t">
                  <td className="py-1.5 pr-4 font-medium">{s.model}</td>
                  <td
                    className={cn(
                      'py-1.5 pr-4',
                      s.passed === s.cases ? 'text-success' : 'text-warning',
                    )}
                  >
                    {s.passed} of {s.cases}
                  </td>
                  <td className="py-1.5 pr-4">{s.failedToAnswer}</td>
                  <td className="py-1.5 pr-4">{seconds(s.medianMs)}</td>
                  <td className="py-1.5 pr-4">{count(s.tokensIn)}</td>
                  <td className="py-1.5 pr-4">{count(s.tokensOut)}</td>
                  <td className="py-1.5 pr-4">{dollars(s.costMicros)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {cases.length > 0 ? (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold">Case by case</h2>
          <ul className="space-y-3">
            {cases.map((name) => {
              const mine = body?.results.filter((r) => r.caseName === name) ?? [];
              return (
                <li key={name} className="rounded border p-3 text-sm">
                  <p className="font-medium">{name}</p>
                  <p className="whitespace-pre-wrap text-xs text-muted-foreground">
                    A good answer: {mine[0]?.expected.replace(/\n/g, ' · ')}
                  </p>
                  <ul className="mt-2 space-y-1">
                    {models.map((model) => {
                      const result = mine.find((r) => r.model === model);
                      if (!result)
                        return (
                          <li key={model} className="text-xs text-muted-foreground">
                            {model}: not answered yet
                          </li>
                        );
                      return (
                        <li key={model} className="text-xs">
                          <span className={result.ok ? 'text-success' : 'text-warning'}>
                            <span aria-hidden="true">{result.ok ? '✓' : '✕'}</span>{' '}
                            <span className="sr-only">{result.ok ? 'right' : 'wrong'}: </span>
                            {model}
                          </span>{' '}
                          <span className="text-muted-foreground">
                            {seconds(result.durationMs)}
                          </span>
                          {result.error ? <span className="ml-2">{result.error}</span> : null}
                          {result.got && !result.ok ? (
                            <span className="block break-words pl-4 font-mono text-muted-foreground">
                              {result.got}
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
