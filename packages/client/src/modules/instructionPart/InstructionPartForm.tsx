import { useSearchParams, useNavigate, useParams } from 'react-router';
import {
  InstructionPartCreateSchema,
  InstructionPartUpdateSchema,
  type InstructionPartCreate,
} from '@app/shared/instructionPart/instructionPart.schemas.js';
import { recordFields } from '../../records/RecordPicker.js';
import { SchemaForm } from '../../ui/SchemaForm.js';
import { instructionPartApi } from './instructionPart.api.js';

// Owned thin screen (requires the ui block): SchemaForm renders one control
// per InstructionPartCreate field — no hand-bound inputs. Three modes, one file:
// create (/instructionParts/new), edit (/instructionParts/:id), duplicate
// (/instructionParts/new?from=<id> — prefilled; nothing persists until saved).

// Drafts parse through the UPDATE schema, never `CreateSchema.partial()`.
// Two reasons, and the first is a hard one: zod 4 THROWS on `.partial()`
// (and `.pick()`/`.omit()`) over an object carrying a refinement, so the
// moment an app adds a `.superRefine()` to its owned `.schemas.ts` — which
// is exactly what the substitution law invites — this screen went blank with
// every static gate still green. The second is that loose is CORRECT here:
// this only prefills a draft from an existing row, and a row that would fail
// a newly-tightened rule should still open in the form so it can be fixed.
// Submission validates against `InstructionPartCreateSchema` as it always did.
function draftFrom(
  source: Record<string, unknown> | undefined,
): Partial<InstructionPartCreate> | undefined {
  if (!source) return undefined;
  const parsed = InstructionPartUpdateSchema.safeParse(source);
  const draft = (parsed.success ? parsed.data : {}) as Record<string, unknown>;
  // Duplicates get a distinguishable name until the user edits it.
  if (source.name) draft.name = `${String(source.name)} - copy`;
  return draft as Partial<InstructionPartCreate>;
}

const HELP = {
  name: 'What sessions call it, for example "hodor-constitution". Each name is used once.',
  title: 'A few words saying what it is.',
  kind: 'Rules and notes are given to a session in full when it starts. Skills, agent definitions and playbooks are listed, and read when wanted. A playbook says how one thing is done here: a deployment, a release, work with an outside service.',
  service_id: 'For a playbook about an outside service.',
  environment_id: 'For a playbook that is for one environment only.',
  layer:
    'Which sessions get it: all of them (instance), one organisation, one type of repo, one project, or a role.',
  scope:
    'For an organisation, its name as written on the project. For a repo type: hodor, expo, tauri, rails, ruby, python, unity or node. For a role, its name. Leave empty otherwise.',
  project_id: 'Only for a part that belongs to one project.',
  summary: 'One line saying when to use it. Shown to sessions for skills and agent definitions.',
  body: 'The text itself. Saving a changed text makes the next version; earlier versions are kept.',
  source: 'Where the text came from.',
};

export function InstructionPartForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [params] = useSearchParams();
  const from = params.get('from');
  const isEdit = id !== undefined;

  // Edit loads the record; duplicate loads the source record for the draft.
  const sourceId = isEdit ? Number(id) : from !== null ? Number(from) : null;
  const source = instructionPartApi.get.useQuery({
    queryKey: ['instructionPart', sourceId],
    queryData: { params: { id: sourceId ?? 0 } },
    enabled: sourceId !== null,
  });

  const done = (saved: { body: { id: number } }) =>
    void navigate(`/instructionParts/${saved.body.id}`);
  const create = instructionPartApi.create.useMutation({ onSuccess: done });
  const update = instructionPartApi.update.useMutation({ onSuccess: done });
  const pending = create.isPending || update.isPending;

  if (sourceId !== null && source.isPending) return <p>Loading…</p>;

  const defaults = isEdit
    ? (draftFrom(source.data?.body as Record<string, unknown> | undefined) as
        | Partial<InstructionPartCreate>
        | undefined) && {
        ...(InstructionPartUpdateSchema.safeParse(source.data?.body).data ?? {}),
      }
    : draftFrom(
        from !== null ? (source.data?.body as Record<string, unknown> | undefined) : undefined,
      );

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        {isEdit ? 'Edit instruction part' : 'New instruction part'}
      </h1>
      <SchemaForm<InstructionPartCreate>
        schema={InstructionPartCreateSchema}
        entity="InstructionPart"
        submitLabel={isEdit ? 'Save changes' : 'Add part'}
        submitting={pending}
        error={create.isError || update.isError}
        serverError={create.error ?? update.error}
        help={HELP}
        overrides={recordFields(['project_id', 'service_id', 'environment_id'], HELP)}
        {...(defaults ? { defaultValues: defaults } : {})}
        onSubmit={(body) => {
          if (isEdit) update.mutate({ params: { id: Number(id) }, body });
          else create.mutate({ body });
        }}
      />
    </section>
  );
}
