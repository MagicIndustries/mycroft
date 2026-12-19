import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { DecisionView } from '@app/shared/decision/decisionView.js';
import { Button } from '../../components/ui/button.js';
import { SelectField } from '../../form/SelectField.js';
import { RecordPicker } from '../../records/RecordPicker.js';
import { Pill } from '../../ui/RecordView.js';
import { decisionApi } from './decision.api.js';
import { KIND, REVIEW, SCOPE, WIDER } from './review.js';
import { Markdown } from '../../ui/Markdown.js';

// The register: every decision, rule, preference, standing instruction and
// assumption that a session or a person has put on record, across every
// project, newest first. It opens on what has not been reviewed. Each one says
// how far it applies and where it was made; widening is done here or in the
// thread, one step at a time. The choices are kept in the address, so a view
// can be linked to.

const ANY = 'any';

export function DecisionList() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const pick = (name: string, initial = ANY) => params.get(name) ?? initial;
  const project = pick('project');
  const repo = pick('repo');
  const review = pick('review', 'unreviewed');
  const kind = pick('kind');
  const scope = pick('scope');

  const list = decisionApi.views.useQuery({ queryKey: ['decisions', 'views'] });
  const all = useMemo(
    () => (list.data?.status === 200 ? (list.data.body.items as DecisionView[]) : []),
    [list.data],
  );
  const update = decisionApi.update.useMutation({
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['decisions'] }),
  });
  const [collectFrom, setCollectFrom] = useState<number | null>(null);
  const collect = decisionApi.collect.useMutation({
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['decisions'] }),
  });
  const collected = collect.data?.status === 200 ? collect.data.body : null;
  const names = (of: (row: DecisionView) => string | null) =>
    [...new Set(all.map(of).filter((name): name is string => name !== null))].sort();
  const shown = all.filter(
    (row) =>
      (project === ANY || row.project === project) &&
      (repo === ANY || row.repo === repo) &&
      (review === ANY || row.review === review) &&
      (kind === ANY || row.kind === kind) &&
      (scope === ANY || row.scope === scope),
  );
  const waiting = all.filter((row) => row.review === 'unreviewed').length;

  const set = (name: string, value: string) => {
    const next = new URLSearchParams(params);
    // "any" is kept for review, whose own default is not "any".
    if (value === '' || (value === ANY && name !== 'review')) next.delete(name);
    else next.set(name, value);
    setParams(next, { replace: true });
  };

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Decisions and rules</h1>
          <p className="text-sm text-muted-foreground">
            What sessions and people have put on record: decisions, rules, preferences, standing
            instructions and assumptions, each with how far it applies. {waiting} not yet reviewed.
          </p>
        </div>
        <Button variant="outline" onClick={() => void navigate('/decisions/new')}>
          Record a decision
        </Button>
      </header>

      <div className="max-w-3xl rounded-lg border bg-card p-4">
        <p className="text-sm font-medium">Collect what is already written down</p>
        <p className="mb-3 text-sm text-muted-foreground">
          Reads a project's repos on this machine for rules and decisions already in CLAUDE.md,
          AGENTS.md, rules files, decision records and session notes, and adds the ones not yet
          here, unreviewed. Nothing in the repos is changed.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <RecordPicker
            kind="project"
            label="Project"
            value={collectFrom}
            onChange={setCollectFrom}
          />
          <Button
            disabled={collectFrom === null || collect.isPending}
            onClick={() =>
              collectFrom !== null && collect.mutate({ body: { project_id: collectFrom } })
            }
          >
            {collect.isPending ? 'Reading…' : 'Collect'}
          </Button>
        </div>
        {collect.isError ? (
          <p className="mt-2 text-sm text-destructive">The repos could not be read.</p>
        ) : null}
        {collected ? (
          <div className="mt-3 text-sm">
            <p>
              {collected.found} found, {collected.added} new to the register.
            </p>
            <ul className="mt-1 list-disc pl-5 text-xs text-muted-foreground">
              {collected.files.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <div className="grid max-w-5xl gap-4 sm:grid-cols-5">
        <SelectField
          label="Project"
          value={project}
          onChange={(value) => set('project', value)}
          options={[ANY, ...names((row) => row.project)]}
        />
        <SelectField
          label="Repo"
          value={repo}
          onChange={(value) => set('repo', value)}
          options={[ANY, ...names((row) => row.repo)]}
        />
        <SelectField
          label="Review"
          value={review}
          onChange={(value) => set('review', value || ANY)}
          options={[ANY, ...Object.keys(REVIEW)]}
        />
        <SelectField
          label="Kind"
          value={kind}
          onChange={(value) => set('kind', value)}
          options={[ANY, ...Object.keys(KIND)]}
        />
        <SelectField
          label="Applies to"
          value={scope}
          onChange={(value) => set('scope', value)}
          options={[ANY, ...Object.keys(SCOPE)]}
        />
      </div>

      {list.isPending ? (
        <p>Loading…</p>
      ) : list.isError ? (
        <p className="text-sm text-destructive">The register could not be loaded.</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing on record matches.</p>
      ) : (
        <ul className="space-y-3">
          {shown.map((row) => {
            const state = REVIEW[row.review] ?? { label: row.review, tone: 'muted' as const };
            const wider = WIDER[row.scope];
            return (
              <li key={row.id} className="rounded-lg border bg-card p-4">
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <Pill tone={state.tone}>{state.label}</Pill>
                  <span className="text-muted-foreground">{KIND[row.kind] ?? row.kind}</span>
                  <span className="text-muted-foreground">·</span>
                  <span>
                    applies to <span className="font-medium">{SCOPE[row.scope]}</span>
                    {row.scopeAsked && row.scopeAsked !== row.scope ? (
                      <span className="text-muted-foreground">
                        {' '}
                        (the session wanted {SCOPE[row.scopeAsked]})
                      </span>
                    ) : null}
                  </span>
                  {wider ? (
                    <button
                      type="button"
                      className="rounded border px-2 text-xs hover:bg-accent"
                      disabled={update.isPending}
                      onClick={() =>
                        update.mutate({ params: { id: row.id }, body: { scope: wider } })
                      }
                    >
                      Widen to {SCOPE[wider]}
                    </button>
                  ) : null}
                </p>
                <Link className="mt-1 block font-medium" to={`/decisions/${row.id}`}>
                  {row.title}
                </Link>
                {/* The start of the decision, drawn as it will be when opened: about
                    four lines of it, cut off cleanly. */}
                <div className="mt-1 max-h-[5.5rem] overflow-hidden text-muted-foreground">
                  <Markdown text={row.decision} mode="markdown" breaks className="text-sm" />
                </div>
                <p className="mt-2 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                  <span>{row.project ?? 'no project'}</span>
                  {row.repo ? <span>repo {row.repo}</span> : null}
                  {row.thread_id !== null ? (
                    <Link className="underline" to={`/console?t=${row.thread_id}`}>
                      made in "{row.thread ?? `thread ${row.thread_id}`}"
                    </Link>
                  ) : null}
                  <span>
                    {row.collectedAt
                      ? `collected from ${row.source ?? 'a file'}`
                      : `by ${row.session ?? 'a person'}`}
                  </span>
                  <span>{new Date(row.createdAt).toLocaleString()}</span>
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
