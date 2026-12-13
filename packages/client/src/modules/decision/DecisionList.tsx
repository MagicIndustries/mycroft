import { useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import type { Decision } from '@app/shared/decision/decision.schemas.js';
import { Button } from '../../components/ui/button.js';
import { SelectField } from '../../form/SelectField.js';
import { RecordPicker, useRecordNames } from '../../records/RecordPicker.js';
import { Pill } from '../../ui/RecordView.js';
import { decisionApi } from './decision.api.js';
import { KIND, REVIEW } from './review.js';

// The decision log, across every project. It opens on what has not been
// reviewed, newest first; pick a project to go through that project's log
// alone. The choices are kept in the address, so a view can be linked to.

// The most one list request may ask for (the query schema's own ceiling).
// Beyond this the log needs paging on the server; the count below says when.
const MOST = 200;
const ANY = 'any';

export function DecisionList() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const project = params.get('project') ? Number(params.get('project')) : null;
  const review = params.get('review') ?? 'unreviewed';
  const kind = params.get('kind') ?? ANY;
  const projectName = useRecordNames('project');

  const list = decisionApi.list.useQuery({
    queryKey: ['decisions', 'all'],
    queryData: { query: { page: 1, pageSize: MOST, sortBy: 'id', sortDir: 'desc' } },
  });
  const all = useMemo(
    () => (list.data?.status === 200 ? (list.data.body.items as Decision[]) : []),
    [list.data],
  );
  const total = list.data?.status === 200 ? list.data.body.total : 0;
  const shown = all.filter(
    (row) =>
      (project === null || row.project_id === project) &&
      (review === ANY || row.review === review) &&
      (kind === ANY || row.kind === kind),
  );
  const waiting = all.filter((row) => row.review === 'unreviewed').length;

  const set = (name: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null) next.delete(name);
    else next.set(name, value);
    setParams(next, { replace: true });
  };

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Decisions</h1>
          <p className="text-sm text-muted-foreground">
            What sessions and people have settled about how things are done and how products behave.{' '}
            {waiting} not yet reviewed.
            {total > MOST ? ` Showing the newest ${MOST} of ${total}.` : ''}
          </p>
        </div>
        <Button variant="outline" onClick={() => void navigate('/decisions/new')}>
          Record a decision
        </Button>
      </header>

      <div className="grid max-w-3xl gap-4 sm:grid-cols-3">
        <RecordPicker
          kind="project"
          label="Project"
          value={project}
          onChange={(id) => set('project', id === null ? null : String(id))}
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
          onChange={(value) => set('kind', value || ANY)}
          options={[ANY, ...Object.keys(KIND)]}
        />
      </div>

      {list.isPending ? (
        <p>Loading…</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">No decisions match.</p>
      ) : (
        <ul className="space-y-3">
          {shown.map((row) => {
            const state = REVIEW[row.review] ?? { label: row.review, tone: 'muted' as const };
            return (
              <li key={row.id} className="rounded-lg border bg-card p-4">
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <Pill tone={state.tone}>{state.label}</Pill>
                  <span className="text-muted-foreground">{KIND[row.kind] ?? row.kind}</span>
                  <span className="text-muted-foreground">·</span>
                  {row.project_id ? (
                    <button
                      type="button"
                      className="underline"
                      onClick={() => set('project', String(row.project_id))}
                    >
                      {projectName(row.project_id) || `project ${row.project_id}`}
                    </button>
                  ) : (
                    <span>Every project</span>
                  )}
                  <span className="text-muted-foreground">
                    · {new Date(row.createdAt).toLocaleDateString()}
                  </span>
                </p>
                <Link className="mt-1 block font-medium" to={`/decisions/${row.id}`}>
                  {row.title}
                </Link>
                <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-sm text-muted-foreground">
                  {row.decision}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
