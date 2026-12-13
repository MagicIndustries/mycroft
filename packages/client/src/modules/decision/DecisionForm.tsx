import { useSearchParams, useNavigate, useParams } from 'react-router';
import {
  DecisionCreateSchema,
  DecisionUpdateSchema,
  type DecisionCreate,
} from '@app/shared/decision/decision.schemas.js';
import { recordFields } from '../../records/RecordPicker.js';
import { SchemaForm } from '../../ui/SchemaForm.js';
import { decisionApi } from './decision.api.js';

// Owned thin screen (requires the ui block): SchemaForm renders one control
// per DecisionCreate field — no hand-bound inputs. Three modes, one file:
// create (/decisions/new), edit (/decisions/:id), duplicate
// (/decisions/new?from=<id> — prefilled; nothing persists until saved).

// Drafts parse through the UPDATE schema, never `CreateSchema.partial()`.
// Two reasons, and the first is a hard one: zod 4 THROWS on `.partial()`
// (and `.pick()`/`.omit()`) over an object carrying a refinement, so the
// moment an app adds a `.superRefine()` to its owned `.schemas.ts` — which
// is exactly what the substitution law invites — this screen went blank with
// every static gate still green. The second is that loose is CORRECT here:
// this only prefills a draft from an existing row, and a row that would fail
// a newly-tightened rule should still open in the form so it can be fixed.
// Submission validates against `DecisionCreateSchema` as it always did.
function draftFrom(
  source: Record<string, unknown> | undefined,
): Partial<DecisionCreate> | undefined {
  if (!source) return undefined;
  const parsed = DecisionUpdateSchema.safeParse(source);
  const draft = (parsed.success ? parsed.data : {}) as Record<string, unknown>;
  // Duplicates get a distinguishable title until the user edits it.
  if (source.title) draft.title = `${String(source.title)} - copy`;
  return draft as Partial<DecisionCreate>;
}

const HELP = {
  project_id: 'The project it is about. Leave empty for one that holds everywhere.',
  title: 'The decision in one line.',
  kind: 'Architecture (an ADR), a rule or convention, how the product behaves, a process, or an assumption being worked from.',
  context: 'What forced the decision, and the options not taken.',
  decision: 'What was decided, stated so it can be checked.',
  consequences: 'What follows from it.',
  source: 'Where it is written down, if anywhere: a file, a commit, an issue.',
  review: 'Leave as unreviewed unless you are recording one you have already settled.',
};

export function DecisionForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [params] = useSearchParams();
  const from = params.get('from');
  const isEdit = id !== undefined;

  // Edit loads the record; duplicate loads the source record for the draft.
  const sourceId = isEdit ? Number(id) : from !== null ? Number(from) : null;
  const source = decisionApi.get.useQuery({
    queryKey: ['decision', sourceId],
    queryData: { params: { id: sourceId ?? 0 } },
    enabled: sourceId !== null,
  });

  const done = (saved: { body: { id: number } }) => void navigate(`/decisions/${saved.body.id}`);
  const create = decisionApi.create.useMutation({ onSuccess: done });
  const update = decisionApi.update.useMutation({ onSuccess: done });
  const pending = create.isPending || update.isPending;

  if (sourceId !== null && source.isPending) return <p>Loading…</p>;

  const defaults = isEdit
    ? (draftFrom(source.data?.body as Record<string, unknown> | undefined) as
        | Partial<DecisionCreate>
        | undefined) && {
        ...(DecisionUpdateSchema.safeParse(source.data?.body).data ?? {}),
      }
    : draftFrom(
        from !== null ? (source.data?.body as Record<string, unknown> | undefined) : undefined,
      );

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        {isEdit ? 'Edit decision' : 'Record a decision'}
      </h1>
      <SchemaForm<DecisionCreate>
        schema={DecisionCreateSchema}
        entity="Decision"
        submitLabel={isEdit ? 'Save changes' : 'Record it'}
        submitting={pending}
        error={create.isError || update.isError}
        serverError={create.error ?? update.error}
        help={HELP}
        omit={['fromSession_id', 'reviewedAt', 'reviewNote']}
        overrides={recordFields(['project_id'], HELP)}
        {...(defaults ? { defaultValues: defaults } : {})}
        onSubmit={(body) => {
          if (isEdit) update.mutate({ params: { id: Number(id) }, body });
          else create.mutate({ body });
        }}
      />
    </section>
  );
}
