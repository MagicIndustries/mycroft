import { useSearchParams, useNavigate, useParams } from 'react-router';
import {
  OrganisationCreateSchema,
  OrganisationUpdateSchema,
  type OrganisationCreate,
} from '@app/shared/organisation/organisation.schemas.js';
import { RECORD_HELP } from '../../records/help.js';
import { SchemaForm } from '../../ui/SchemaForm.js';
import { organisationApi } from './organisation.api.js';

// Owned thin screen (requires the ui block): SchemaForm renders one control
// per OrganisationCreate field — no hand-bound inputs. Three modes, one file:
// create (/organisations/new), edit (/organisations/:id), duplicate
// (/organisations/new?from=<id> — prefilled; nothing persists until saved).

// Drafts parse through the UPDATE schema, never `CreateSchema.partial()`.
// Two reasons, and the first is a hard one: zod 4 THROWS on `.partial()`
// (and `.pick()`/`.omit()`) over an object carrying a refinement, so the
// moment an app adds a `.superRefine()` to its owned `.schemas.ts` — which
// is exactly what the substitution law invites — this screen went blank with
// every static gate still green. The second is that loose is CORRECT here:
// this only prefills a draft from an existing row, and a row that would fail
// a newly-tightened rule should still open in the form so it can be fixed.
// Submission validates against `OrganisationCreateSchema` as it always did.
function draftFrom(
  source: Record<string, unknown> | undefined,
): Partial<OrganisationCreate> | undefined {
  if (!source) return undefined;
  const parsed = OrganisationUpdateSchema.safeParse(source);
  const draft = (parsed.success ? parsed.data : {}) as Record<string, unknown>;
  // Duplicates get a distinguishable name until the user edits it.
  if (source.name) draft.name = `${String(source.name)} - copy`;
  return draft as Partial<OrganisationCreate>;
}

export function OrganisationForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [params] = useSearchParams();
  const from = params.get('from');
  const isEdit = id !== undefined;

  // Edit loads the record; duplicate loads the source record for the draft.
  const sourceId = isEdit ? Number(id) : from !== null ? Number(from) : null;
  const source = organisationApi.get.useQuery({
    queryKey: ['organisation', sourceId],
    queryData: { params: { id: sourceId ?? 0 } },
    enabled: sourceId !== null,
  });

  const done = (saved: { body: { id: number } }) =>
    void navigate(`/organisations/${saved.body.id}`);
  const create = organisationApi.create.useMutation({ onSuccess: done });
  const update = organisationApi.update.useMutation({ onSuccess: done });
  const pending = create.isPending || update.isPending;

  if (sourceId !== null && source.isPending) return <p>Loading…</p>;

  const defaults = isEdit
    ? (draftFrom(source.data?.body as Record<string, unknown> | undefined) as
        | Partial<OrganisationCreate>
        | undefined) && {
        ...(OrganisationUpdateSchema.safeParse(source.data?.body).data ?? {}),
      }
    : draftFrom(
        from !== null ? (source.data?.body as Record<string, unknown> | undefined) : undefined,
      );

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        {isEdit ? 'Edit organisation' : 'New organisation'}
      </h1>
      <SchemaForm<OrganisationCreate>
        schema={OrganisationCreateSchema}
        entity="Organisation"
        submitLabel={isEdit ? 'Save changes' : 'Add organisation'}
        submitting={pending}
        error={create.isError || update.isError}
        serverError={create.error ?? update.error}
        help={RECORD_HELP.organisation}
        {...(defaults ? { defaultValues: defaults } : {})}
        onSubmit={(body) => {
          if (isEdit) update.mutate({ params: { id: Number(id) }, body });
          else create.mutate({ body });
        }}
      />
    </section>
  );
}
