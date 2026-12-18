import { useSearchParams, useNavigate, useParams } from 'react-router';
import {
  ProjectCreateSchema,
  ProjectUpdateSchema,
  type ProjectCreate,
} from '@app/shared/project/project.schemas.js';
import { recordFields } from '../../records/RecordPicker.js';
import { SchemaForm } from '../../ui/SchemaForm.js';
import { projectApi } from './project.api.js';

// Owned thin screen (requires the ui block): SchemaForm renders one control
// per ProjectCreate field — no hand-bound inputs. Three modes, one file:
// create (/projects/new), edit (/projects/:id), duplicate
// (/projects/new?from=<id> — prefilled; nothing persists until saved).

// Drafts parse through the UPDATE schema, never `CreateSchema.partial()`.
// Two reasons, and the first is a hard one: zod 4 THROWS on `.partial()`
// (and `.pick()`/`.omit()`) over an object carrying a refinement, so the
// moment an app adds a `.superRefine()` to its owned `.schemas.ts` — which
// is exactly what the substitution law invites — this screen went blank with
// every static gate still green. The second is that loose is CORRECT here:
// this only prefills a draft from an existing row, and a row that would fail
// a newly-tightened rule should still open in the form so it can be fixed.
// Submission validates against `ProjectCreateSchema` as it always did.
function draftFrom(
  source: Record<string, unknown> | undefined,
): Partial<ProjectCreate> | undefined {
  if (!source) return undefined;
  const parsed = ProjectUpdateSchema.safeParse(source);
  const draft = (parsed.success ? parsed.data : {}) as Record<string, unknown>;
  // Duplicates get a distinguishable name until the user edits it.
  if (source.name) draft.name = `${String(source.name)} - copy`;
  return draft as Partial<ProjectCreate>;
}

const HELP = {
  organisation_id:
    'Whose work it is. Secrets, connections and rules marked for an organisation go only to its projects.',
  assemblesInstructions:
    'Give this project’s sessions their rules from Mycroft’s instruction parts when they start. Leave off while the rules are still in the repo’s own files, or sessions get them twice.',
  requestsNeedApproval:
    'When another project’s session asks for work here, hold the request for your yes. Off means it is done on request.',
  alertsOnRequests: 'Tell you when work is asked of this project, and when it ends.',
  alertsOnChanges:
    'Tell you when this project’s repo gains commits on its main branch or a new tag.',
  keepsCheckoutCurrent:
    'When a thread’s work lands on the repo’s default branch, bring your own checkout up to date. Fast-forward only: it never merges, and it stops if your files are in the way.',
};

export function ProjectForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [params] = useSearchParams();
  const from = params.get('from');
  const isEdit = id !== undefined;

  // Edit loads the record; duplicate loads the source record for the draft.
  const sourceId = isEdit ? Number(id) : from !== null ? Number(from) : null;
  const source = projectApi.get.useQuery({
    queryKey: ['project', sourceId],
    queryData: { params: { id: sourceId ?? 0 } },
    enabled: sourceId !== null,
  });

  const done = (saved: { body: { id: number } }) => void navigate(`/projects/${saved.body.id}`);
  const create = projectApi.create.useMutation({ onSuccess: done });
  const update = projectApi.update.useMutation({ onSuccess: done });
  const pending = create.isPending || update.isPending;

  if (sourceId !== null && source.isPending) return <p>Loading…</p>;

  const defaults = isEdit
    ? (draftFrom(source.data?.body as Record<string, unknown> | undefined) as
        | Partial<ProjectCreate>
        | undefined) && {
        ...(ProjectUpdateSchema.safeParse(source.data?.body).data ?? {}),
      }
    : draftFrom(
        from !== null ? (source.data?.body as Record<string, unknown> | undefined) : undefined,
      );

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        {isEdit ? 'Edit project' : 'New Project'}
      </h1>
      <SchemaForm<ProjectCreate>
        schema={ProjectCreateSchema}
        entity="Project"
        submitLabel={isEdit ? 'Save changes' : 'Create project'}
        submitting={pending}
        error={create.isError || update.isError}
        serverError={create.error ?? update.error}
        help={HELP}
        overrides={recordFields(['organisation_id'], HELP)}
        {...(defaults ? { defaultValues: defaults } : {})}
        onSubmit={(body) => {
          if (isEdit) update.mutate({ params: { id: Number(id) }, body });
          else create.mutate({ body });
        }}
      />
    </section>
  );
}
