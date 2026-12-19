import { useSearchParams, useNavigate, useParams } from 'react-router';
import {
  WorkLimitCreateSchema,
  WorkLimitUpdateSchema,
  type WorkLimitCreate,
} from '@app/shared/workLimit/workLimit.schemas.js';
import { SchemaForm } from '../../ui/SchemaForm.js';
import { workLimitApi } from './workLimit.api.js';

// Owned thin screen (requires the ui block): SchemaForm renders one control
// per WorkLimitCreate field — no hand-bound inputs. Three modes, one file:
// create (/workLimits/new), edit (/workLimits/:id), duplicate
// (/workLimits/new?from=<id> — prefilled; nothing persists until saved).

// Drafts parse through the UPDATE schema, never `CreateSchema.partial()`.
// Two reasons, and the first is a hard one: zod 4 THROWS on `.partial()`
// (and `.pick()`/`.omit()`) over an object carrying a refinement, so the
// moment an app adds a `.superRefine()` to its owned `.schemas.ts` — which
// is exactly what the substitution law invites — this screen went blank with
// every static gate still green. The second is that loose is CORRECT here:
// this only prefills a draft from an existing row, and a row that would fail
// a newly-tightened rule should still open in the form so it can be fixed.
// Submission validates against `WorkLimitCreateSchema` as it always did.
function draftFrom(
  source: Record<string, unknown> | undefined,
): Partial<WorkLimitCreate> | undefined {
  if (!source) return undefined;
  const parsed = WorkLimitUpdateSchema.safeParse(source);
  const draft = (parsed.success ? parsed.data : {}) as Record<string, unknown>;
  // Duplicates get a distinguishable name until the user edits it.
  if (source.name) draft.name = `${String(source.name)} - copy`;
  return draft as Partial<WorkLimitCreate>;
}

export function WorkLimitForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [params] = useSearchParams();
  const from = params.get('from');
  const isEdit = id !== undefined;

  // Edit loads the record; duplicate loads the source record for the draft.
  const sourceId = isEdit ? Number(id) : from !== null ? Number(from) : null;
  const source = workLimitApi.get.useQuery({
    queryKey: ['workLimit', sourceId],
    queryData: { params: { id: sourceId ?? 0 } },
    enabled: sourceId !== null,
  });

  const done = (saved: { body: { id: number } }) => void navigate(`/workLimits/${saved.body.id}`);
  const create = workLimitApi.create.useMutation({ onSuccess: done });
  const update = workLimitApi.update.useMutation({ onSuccess: done });
  const pending = create.isPending || update.isPending;

  if (sourceId !== null && source.isPending) return <p>Loading…</p>;

  const defaults = isEdit
    ? (draftFrom(source.data?.body as Record<string, unknown> | undefined) as
        | Partial<WorkLimitCreate>
        | undefined) && {
        ...(WorkLimitUpdateSchema.safeParse(source.data?.body).data ?? {}),
      }
    : draftFrom(
        from !== null ? (source.data?.body as Record<string, unknown> | undefined) : undefined,
      );

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        {isEdit ? 'Edit workLimit' : 'New WorkLimit'}
      </h1>
      <SchemaForm<WorkLimitCreate>
        schema={WorkLimitCreateSchema}
        entity="WorkLimit"
        submitLabel={isEdit ? 'Save changes' : 'Create workLimit'}
        submitting={pending}
        error={create.isError || update.isError}
        serverError={create.error ?? update.error}
        {...(defaults ? { defaultValues: defaults } : {})}
        onSubmit={(body) => {
          if (isEdit) update.mutate({ params: { id: Number(id) }, body });
          else create.mutate({ body });
        }}
      />
    </section>
  );
}
