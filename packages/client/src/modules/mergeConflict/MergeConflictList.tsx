import { BranchLink, CommitLink } from '../../ui/GitLinks.js';
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { ConflictView } from '@app/shared/mergeConflict/conflictView.js';
import { SelectField } from '../../form/SelectField.js';
import { Pill } from '../../ui/RecordView.js';
import { mergeConflictApi } from './mergeConflict.api.js';
import { KEPT, RULED_BY, STATE, againstWords } from './words.js';
import { Markdown } from '../../ui/Markdown.js';

// Every merge conflict Mycroft has found between threads' branches and their
// repos, newest first: what conflicted, how it ended, what was kept and why,
// and who ruled when a side had to give way. Pick a project, a repo or a state
// to narrow it; the choices are kept in the address, so a view can be linked.

const ANY = 'any';

export function MergeConflictList() {
  const [params, setParams] = useSearchParams();
  const project = params.get('project') ?? ANY;
  const repo = params.get('repo') ?? ANY;
  const state = params.get('state') ?? ANY;

  const list = mergeConflictApi.views.useQuery({ queryKey: ['mergeConflicts', 'views'] });
  const all = useMemo(
    () => (list.data?.status === 200 ? (list.data.body.items as ConflictView[]) : []),
    [list.data],
  );
  const names = (pick: (row: ConflictView) => string | null) =>
    [...new Set(all.map(pick).filter((name): name is string => name !== null))].sort();
  const shown = all.filter(
    (row) =>
      (project === ANY || row.project === project) &&
      (repo === ANY || row.repo === repo) &&
      (state === ANY ||
        (state === 'no ruling' ? row.unruled : false) ||
        (state === 'no reason given' ? row.unexplained : false) ||
        row.state === state),
  );
  const flagged = all.filter((row) => row.unruled || row.unexplained).length;

  const set = (name: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value === ANY || value === '') next.delete(name);
    else next.set(name, value);
    setParams(next, { replace: true });
  };

  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Merge conflicts</h1>
        <p className="text-sm text-muted-foreground">
          Every conflict found between threads' branches, how each was resolved, and why.{' '}
          {all.filter((row) => row.state === 'open').length} open
          {flagged > 0 ? `, ${flagged} to look at (no ruling, or no reason given)` : ''}.
        </p>
      </header>

      <div className="grid max-w-3xl gap-4 sm:grid-cols-3">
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
          label="State"
          value={state}
          onChange={(value) => set('state', value)}
          options={[ANY, ...Object.keys(STATE), 'no ruling', 'no reason given']}
        />
      </div>

      {list.isPending ? (
        <p>Loading…</p>
      ) : list.isError ? (
        <p className="text-sm text-destructive">The conflicts could not be loaded.</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {all.length === 0 ? 'No conflict has been found yet.' : 'No conflicts match.'}
        </p>
      ) : (
        <ul className="space-y-3">
          {shown.map((row) => (
            <li key={row.id} id={`c${row.id}`} className="rounded-lg border bg-card p-4 text-sm">
              <p className="flex flex-wrap items-center gap-2">
                <Pill tone={STATE[row.state].tone}>{STATE[row.state].label}</Pill>
                {row.unruled ? <Pill tone="destructive">A side dropped, no ruling</Pill> : null}
                {row.unexplained ? <Pill tone="warning">No reason given</Pill> : null}
                <span className="text-muted-foreground">
                  #{row.id} · {row.repo}
                  {row.project ? ` · ${row.project}` : ''} ·{' '}
                  {new Date(row.createdAt).toLocaleString()}
                </span>
              </p>
              <p className="mt-1 font-medium">
                <Link className="underline" to={`/console?t=${row.thread_id}`}>
                  {row.thread}
                </Link>{' '}
                {againstWords(row)}
              </p>
              <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
                {row.files.join(', ')}
              </p>
              {row.note ? <p className="mt-1 text-muted-foreground">{row.note}</p> : null}
              {row.asked ? <Said label="Asked" text={row.asked} web={row.repoUrl} /> : null}
              {row.ruling || row.rulingReason ? (
                <Said
                  label={
                    row.ruledBy ? `Ruled by ${RULED_BY[row.ruledBy]}` : 'Mycroft could not rule'
                  }
                  text={row.ruling ?? row.rulingReason ?? ''}
                  web={row.repoUrl}
                />
              ) : null}
              {row.ruling && row.rulingReason && row.ruledBy === 'mycroft' ? (
                <Said label="Reason" text={row.rulingReason} web={row.repoUrl} />
              ) : null}
              {row.kept ? (
                <>
                  <Said
                    label={`${row.reportedBy ?? 'A session'} ${KEPT[row.kept]}`}
                    text={row.whatKept ?? ''}
                    web={row.repoUrl}
                  />
                  {row.reasoning ? (
                    <Said label="Why" text={row.reasoning} web={row.repoUrl} />
                  ) : null}
                </>
              ) : null}
              <p className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
                <span>
                  branch <BranchLink web={row.repoUrl} branch={row.branch} />
                </span>
                {row.resolutionSha ? (
                  <span>
                    commit <CommitLink web={row.repoUrl} sha={row.resolutionSha} />
                  </span>
                ) : null}
                {row.resolvedAt ? (
                  <span>ended {new Date(row.resolvedAt).toLocaleString()}</span>
                ) : null}
                {row.decision_id ? (
                  <Link className="underline" to={`/decisions/${row.decision_id}`}>
                    decision #{row.decision_id}
                  </Link>
                ) : null}
                <Link className="underline" to={`/mergeConflicts/${row.id}`}>
                  the record
                </Link>
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Something a session or an arbiter wrote, under a line saying whose it is; drawn as markdown. */
function Said({ label, text, web }: { label: string; text: string; web: string | null }) {
  return (
    <div className="mt-2">
      <p className="text-muted-foreground">{label}:</p>
      <Markdown text={text} web={web} mode="markdown" className="mt-1" />
    </div>
  );
}
