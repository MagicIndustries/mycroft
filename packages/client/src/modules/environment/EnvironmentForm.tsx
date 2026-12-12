import { useSearchParams, useNavigate, useParams } from 'react-router';
import {
  EnvironmentCreateSchema,
  EnvironmentUpdateSchema,
  type EnvironmentCreate,
} from '@app/shared/environment/environment.schemas.js';
import { RECORD_HELP } from '../../records/help.js';
import { SchemaForm } from '../../ui/SchemaForm.js';
import { environmentApi } from './environment.api.js';

// Owned thin screen (requires the ui block): SchemaForm renders one control
// per EnvironmentCreate field — no hand-bound inputs. Three modes, one file:
// create (/environments/new), edit (/environments/:id), duplicate
// (/environments/new?from=<id> — prefilled; nothing persists until saved).

// Drafts parse through the UPDATE schema, never `CreateSchema.partial()`.
// Two reasons, and the first is a hard one: zod 4 THROWS on `.partial()`
// (and `.pick()`/`.omit()`) over an object carrying a refinement, so the
// moment an app adds a `.superRefine()` to its owned `.schemas.ts` — which
// is exactly what the substitution law invites — this screen went blank with
// every static gate still green. The second is that loose is CORRECT here:
// this only prefills a draft from an existing row, and a row that would fail
// a newly-tightened rule should still open in the form so it can be fixed.
// Submission validates against `EnvironmentCreateSchema` as it always did.
function draftFrom(
  source: Record<string, unknown> | undefined,
): Partial<EnvironmentCreate> | undefined {
  if (!source) return undefined;
  const parsed = EnvironmentUpdateSchema.safeParse(source);
  const draft = (parsed.success ? parsed.data : {}) as Record<string, unknown>;
  // Duplicates get a distinguishable name until the user edits it.
  if (source.name) draft.name = `${String(source.name)} - copy`;
  return draft as Partial<EnvironmentCreate>;
}

export function EnvironmentForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [params] = useSearchParams();
  const from = params.get('from');
  const isEdit = id !== undefined;

  // Edit loads the record; duplicate loads the source record for the draft.
  const sourceId = isEdit ? Number(id) : from !== null ? Number(from) : null;
  const source = environmentApi.get.useQuery({
    queryKey: ['environment', sourceId],
    queryData: { params: { id: sourceId ?? 0 } },
    enabled: sourceId !== null,
  });

  const done = (saved: { body: { id: number } }) => void navigate(`/environments/${saved.body.id}`);
  const create = environmentApi.create.useMutation({ onSuccess: done });
  const update = environmentApi.update.useMutation({ onSuccess: done });
  const pending = create.isPending || update.isPending;

  if (sourceId !== null && source.isPending) return <p>Loading…</p>;

  const defaults = isEdit
    ? (draftFrom(source.data?.body as Record<string, unknown> | undefined) as
        | Partial<EnvironmentCreate>
        | undefined) && {
        ...(EnvironmentUpdateSchema.safeParse(source.data?.body).data ?? {}),
      }
    : draftFrom(
        from !== null ? (source.data?.body as Record<string, unknown> | undefined) : undefined,
      );

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        {isEdit ? 'Edit environment' : 'New environment'}
      </h1>
      <SchemaForm<EnvironmentCreate>
        schema={EnvironmentCreateSchema}
        entity="Environment"
        submitLabel={isEdit ? 'Save changes' : 'Add environment'}
        submitting={pending}
        error={create.isError || update.isError}
        serverError={create.error ?? update.error}
        help={RECORD_HELP.environment}
        {...(defaults ? { defaultValues: defaults } : {})}
        onSubmit={(body) => {
          if (isEdit) update.mutate({ params: { id: Number(id) }, body });
          else create.mutate({ body });
        }}
      />
    </section>
  );
}
