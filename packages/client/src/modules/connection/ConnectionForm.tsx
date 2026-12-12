import { useSearchParams, useNavigate, useParams } from 'react-router';
import {
  ConnectionCreateSchema,
  ConnectionUpdateSchema,
  type ConnectionCreate,
} from '@app/shared/connection/connection.schemas.js';
import { recordFields } from '../../records/RecordPicker.js';
import { SchemaForm } from '../../ui/SchemaForm.js';
import { connectionApi } from './connection.api.js';

// Owned thin screen (requires the ui block): SchemaForm renders one control
// per ConnectionCreate field — no hand-bound inputs. Three modes, one file:
// create (/connections/new), edit (/connections/:id), duplicate
// (/connections/new?from=<id> — prefilled; nothing persists until saved).

// Drafts parse through the UPDATE schema, never `CreateSchema.partial()`.
// Two reasons, and the first is a hard one: zod 4 THROWS on `.partial()`
// (and `.pick()`/`.omit()`) over an object carrying a refinement, so the
// moment an app adds a `.superRefine()` to its owned `.schemas.ts` — which
// is exactly what the substitution law invites — this screen went blank with
// every static gate still green. The second is that loose is CORRECT here:
// this only prefills a draft from an existing row, and a row that would fail
// a newly-tightened rule should still open in the form so it can be fixed.
// Submission validates against `ConnectionCreateSchema` as it always did.
function draftFrom(
  source: Record<string, unknown> | undefined,
): Partial<ConnectionCreate> | undefined {
  if (!source) return undefined;
  const parsed = ConnectionUpdateSchema.safeParse(source);
  const draft = (parsed.success ? parsed.data : {}) as Record<string, unknown>;
  // Duplicates get a distinguishable name until the user edits it.
  if (source.name) draft.name = `${String(source.name)} - copy`;
  return draft as Partial<ConnectionCreate>;
}

const HELP = {
  service_id:
    'The outside service this reaches. Credentials recorded for the same service are offered with it.',
  organisation_id: 'Leave empty for a connection every project may use.',
  project_id: 'Only for a connection that belongs to one project.',
};

export function ConnectionForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [params] = useSearchParams();
  const from = params.get('from');
  const isEdit = id !== undefined;

  // Edit loads the record; duplicate loads the source record for the draft.
  const sourceId = isEdit ? Number(id) : from !== null ? Number(from) : null;
  const source = connectionApi.get.useQuery({
    queryKey: ['connection', sourceId],
    queryData: { params: { id: sourceId ?? 0 } },
    enabled: sourceId !== null,
  });

  const done = (saved: { body: { id: number } }) => void navigate(`/connections/${saved.body.id}`);
  const create = connectionApi.create.useMutation({ onSuccess: done });
  const update = connectionApi.update.useMutation({ onSuccess: done });
  const pending = create.isPending || update.isPending;

  if (sourceId !== null && source.isPending) return <p>Loading…</p>;

  const defaults = isEdit
    ? (draftFrom(source.data?.body as Record<string, unknown> | undefined) as
        | Partial<ConnectionCreate>
        | undefined) && {
        ...(ConnectionUpdateSchema.safeParse(source.data?.body).data ?? {}),
      }
    : draftFrom(
        from !== null ? (source.data?.body as Record<string, unknown> | undefined) : undefined,
      );

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        {isEdit ? 'Edit connection' : 'New connection'}
      </h1>
      <SchemaForm<ConnectionCreate>
        schema={ConnectionCreateSchema}
        entity="Connection"
        submitLabel={isEdit ? 'Save changes' : 'Add connection'}
        submitting={pending}
        error={create.isError || update.isError}
        serverError={create.error ?? update.error}
        help={HELP}
        overrides={recordFields(['service_id', 'organisation_id', 'project_id'], HELP, [
          'service_id',
        ])}
        {...(defaults ? { defaultValues: defaults } : {})}
        onSubmit={(body) => {
          if (isEdit) update.mutate({ params: { id: Number(id) }, body });
          else create.mutate({ body });
        }}
      />
    </section>
  );
}
