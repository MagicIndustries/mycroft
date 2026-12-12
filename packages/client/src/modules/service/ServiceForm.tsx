import { useSearchParams, useNavigate, useParams } from 'react-router';
import {
  ServiceCreateSchema,
  ServiceUpdateSchema,
  type ServiceCreate,
} from '@app/shared/service/service.schemas.js';
import { RECORD_HELP } from '../../records/help.js';
import { SchemaForm } from '../../ui/SchemaForm.js';
import { serviceApi } from './service.api.js';

// Owned thin screen (requires the ui block): SchemaForm renders one control
// per ServiceCreate field — no hand-bound inputs. Three modes, one file:
// create (/services/new), edit (/services/:id), duplicate
// (/services/new?from=<id> — prefilled; nothing persists until saved).

// Drafts parse through the UPDATE schema, never `CreateSchema.partial()`.
// Two reasons, and the first is a hard one: zod 4 THROWS on `.partial()`
// (and `.pick()`/`.omit()`) over an object carrying a refinement, so the
// moment an app adds a `.superRefine()` to its owned `.schemas.ts` — which
// is exactly what the substitution law invites — this screen went blank with
// every static gate still green. The second is that loose is CORRECT here:
// this only prefills a draft from an existing row, and a row that would fail
// a newly-tightened rule should still open in the form so it can be fixed.
// Submission validates against `ServiceCreateSchema` as it always did.
function draftFrom(
  source: Record<string, unknown> | undefined,
): Partial<ServiceCreate> | undefined {
  if (!source) return undefined;
  const parsed = ServiceUpdateSchema.safeParse(source);
  const draft = (parsed.success ? parsed.data : {}) as Record<string, unknown>;
  // Duplicates get a distinguishable name until the user edits it.
  if (source.name) draft.name = `${String(source.name)} - copy`;
  return draft as Partial<ServiceCreate>;
}

export function ServiceForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [params] = useSearchParams();
  const from = params.get('from');
  const isEdit = id !== undefined;

  // Edit loads the record; duplicate loads the source record for the draft.
  const sourceId = isEdit ? Number(id) : from !== null ? Number(from) : null;
  const source = serviceApi.get.useQuery({
    queryKey: ['service', sourceId],
    queryData: { params: { id: sourceId ?? 0 } },
    enabled: sourceId !== null,
  });

  const done = (saved: { body: { id: number } }) => void navigate(`/services/${saved.body.id}`);
  const create = serviceApi.create.useMutation({ onSuccess: done });
  const update = serviceApi.update.useMutation({ onSuccess: done });
  const pending = create.isPending || update.isPending;

  if (sourceId !== null && source.isPending) return <p>Loading…</p>;

  const defaults = isEdit
    ? (draftFrom(source.data?.body as Record<string, unknown> | undefined) as
        | Partial<ServiceCreate>
        | undefined) && {
        ...(ServiceUpdateSchema.safeParse(source.data?.body).data ?? {}),
      }
    : draftFrom(
        from !== null ? (source.data?.body as Record<string, unknown> | undefined) : undefined,
      );

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        {isEdit ? 'Edit service' : 'New service'}
      </h1>
      <SchemaForm<ServiceCreate>
        schema={ServiceCreateSchema}
        entity="Service"
        submitLabel={isEdit ? 'Save changes' : 'Add service'}
        submitting={pending}
        error={create.isError || update.isError}
        serverError={create.error ?? update.error}
        help={RECORD_HELP.service}
        {...(defaults ? { defaultValues: defaults } : {})}
        onSubmit={(body) => {
          if (isEdit) update.mutate({ params: { id: Number(id) }, body });
          else create.mutate({ body });
        }}
      />
    </section>
  );
}
