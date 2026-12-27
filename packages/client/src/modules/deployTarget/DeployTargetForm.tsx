import { useSearchParams, useNavigate, useParams } from 'react-router';
import {
  DeployTargetCreateSchema,
  DeployTargetUpdateSchema,
  type DeployTargetCreate,
} from '@app/shared/deployTarget/deployTarget.schemas.js';
import { recordFields } from '../../records/RecordPicker.js';
import { SchemaForm } from '../../ui/SchemaForm.js';
import { deployTargetApi } from './deployTarget.api.js';

// Owned thin screen (requires the ui block): SchemaForm renders one control
// per DeployTargetCreate field — no hand-bound inputs. Three modes, one file:
// create (/deployTargets/new), edit (/deployTargets/:id), duplicate
// (/deployTargets/new?from=<id> — prefilled; nothing persists until saved).

// Drafts parse through the UPDATE schema, never `CreateSchema.partial()`.
// Two reasons, and the first is a hard one: zod 4 THROWS on `.partial()`
// (and `.pick()`/`.omit()`) over an object carrying a refinement, so the
// moment an app adds a `.superRefine()` to its owned `.schemas.ts` — which
// is exactly what the substitution law invites — this screen went blank with
// every static gate still green. The second is that loose is CORRECT here:
// this only prefills a draft from an existing row, and a row that would fail
// a newly-tightened rule should still open in the form so it can be fixed.
// Submission validates against `DeployTargetCreateSchema` as it always did.
function draftFrom(
  source: Record<string, unknown> | undefined,
): Partial<DeployTargetCreate> | undefined {
  if (!source) return undefined;
  const parsed = DeployTargetUpdateSchema.safeParse(source);
  const draft = (parsed.success ? parsed.data : {}) as Record<string, unknown>;
  // Duplicates get a distinguishable name until the user edits it.
  if (source.name) draft.name = `${String(source.name)} - copy`;
  return draft as Partial<DeployTargetCreate>;
}

const HELP = {
  name: 'What sessions and you call it, for example "core-test". Each name is used once.',
  project_id: 'The project whose code is deployed.',
  environment_id:
    'Where it goes. An environment marked as needing approval holds every deployment a session asks for.',
  adapter:
    'How it is deployed. githubBranch: wait for the commit’s checks to pass, push it to a deploy branch and follow the repo’s deploy workflow to the end. releaseScript: build the app and edge images, ship them over ssh and run the repo’s release.sh on the box. script: fetch the code and run the commands listed in the settings. ansible: run a playbook from the fetched code against an inventory, for setting up machines.',
  playbook_id: 'The playbook a session should read before asking for a deployment here.',
  settings:
    'For githubBranch: branch and workflow are needed (for example test and deploy-test.yml); healthUrl is optional. For releaseScript: host, user, image, appEnv, sshKeySecret and npmTokenSecret are needed; dir, platform, healthUrl, hostKey, checks and files are optional. For script: commands (a list), and secrets (environment variable to secret name). For ansible: playbook and inventory are needed; dir, limit, check, vars, secretVars and sshKeySecret are optional. Secrets are named here, never written here.',
  notes: 'Anything a session should know before deploying here.',
};

export function DeployTargetForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [params] = useSearchParams();
  const from = params.get('from');
  const isEdit = id !== undefined;

  // Edit loads the record; duplicate loads the source record for the draft.
  const sourceId = isEdit ? Number(id) : from !== null ? Number(from) : null;
  const source = deployTargetApi.get.useQuery({
    queryKey: ['deployTarget', sourceId],
    queryData: { params: { id: sourceId ?? 0 } },
    enabled: sourceId !== null,
  });

  const done = (saved: { body: { id: number } }) =>
    void navigate(`/deployTargets/${saved.body.id}`);
  const create = deployTargetApi.create.useMutation({ onSuccess: done });
  const update = deployTargetApi.update.useMutation({ onSuccess: done });
  const pending = create.isPending || update.isPending;

  if (sourceId !== null && source.isPending) return <p>Loading…</p>;

  const defaults = isEdit
    ? (draftFrom(source.data?.body as Record<string, unknown> | undefined) as
        | Partial<DeployTargetCreate>
        | undefined) && {
        ...(DeployTargetUpdateSchema.safeParse(source.data?.body).data ?? {}),
      }
    : draftFrom(
        from !== null ? (source.data?.body as Record<string, unknown> | undefined) : undefined,
      );

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        {isEdit ? 'Edit deploy target' : 'New deploy target'}
      </h1>
      <SchemaForm<DeployTargetCreate>
        schema={DeployTargetCreateSchema}
        entity="DeployTarget"
        submitLabel={isEdit ? 'Save changes' : 'Add deploy target'}
        submitting={pending}
        error={create.isError || update.isError}
        serverError={create.error ?? update.error}
        help={HELP}
        overrides={recordFields(['project_id', 'environment_id', 'playbook_id'], HELP, [
          'project_id',
          'environment_id',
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
