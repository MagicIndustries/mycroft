import { Link, useNavigate, useParams } from 'react-router';
import {
  SecretDescribeSchema,
  SecretStoreSchema,
  type SecretDescribe,
  type SecretStore,
} from '@app/shared/secret/secret.schemas.js';
import { SecretValueField } from './SecretValueField.js';
import { recordFields } from '../../records/RecordPicker.js';
import { SchemaForm } from '../../ui/SchemaForm.js';
import { secretApi } from './secret.api.js';

// A new secret is described and given its value once (/secrets/new). Editing
// (/secrets/:id/edit) changes only the description: the value is never sent
// back to this screen, and is changed by rotating it.

const HELP = {
  name: 'What you will call it, for example "customerio-read". Each name is used once.',
  service_id: 'The outside service it is for.',
  level: 'How much it can do there. Sessions are given read unless they need more.',
  environment_id: 'The one environment it works against. Leave empty for any.',
  organisation_id: 'Whose it is. Only that organisation’s projects may be given it.',
  project_id: 'Leave empty for a secret that several projects share.',
  description: 'What it is allowed to do, and where it was made.',
  value:
    'Stored sealed. It is not shown again after you save. Load a key or certificate from its file.',
};

const RECORDS = recordFields(
  ['service_id', 'environment_id', 'organisation_id', 'project_id'],
  HELP,
  ['service_id'],
);

export function SecretForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEdit = id !== undefined;

  const existing = secretApi.get.useQuery({
    queryKey: ['secret', Number(id)],
    queryData: { params: { id: Number(id) } },
    enabled: isEdit,
  });

  const done = (saved: { body: { id: number } }) => void navigate(`/secrets/${saved.body.id}`);
  const create = secretApi.create.useMutation({ onSuccess: done });
  const update = secretApi.update.useMutation({ onSuccess: done });

  if (isEdit) {
    if (existing.isPending) return <p>Loading…</p>;
    const defaults = SecretDescribeSchema.safeParse(existing.data?.body).data;
    return (
      <section className="space-y-6">
        <header>
          <h1 className="text-2xl font-semibold tracking-tight">Edit secret</h1>
          <p className="text-sm text-muted-foreground">
            This changes how the secret is described. The stored value is never shown here.{' '}
            <Link className="underline" to={`/secrets/${id}/rotate`}>
              Replace the value
            </Link>
          </p>
        </header>
        <SchemaForm<SecretDescribe>
          schema={SecretDescribeSchema}
          entity="Secret"
          submitLabel="Save changes"
          submitting={update.isPending}
          error={update.isError}
          serverError={update.error}
          help={HELP}
          overrides={RECORDS}
          {...(defaults ? { defaultValues: defaults } : {})}
          onSubmit={(body) => update.mutate({ params: { id: Number(id) }, body })}
        />
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">New secret</h1>
        <p className="text-sm text-muted-foreground">
          A credential Mycroft holds for an outside service. Make one for each level of access the
          service lets you create, so a session can be given the least that does its job.
        </p>
      </header>
      <SchemaForm<SecretStore>
        schema={SecretStoreSchema}
        entity="Secret"
        submitLabel="Store secret"
        submitting={create.isPending}
        error={create.isError}
        serverError={create.error}
        help={HELP}
        defaultValues={{ level: 'read' }}
        overrides={{
          ...RECORDS,
          value: (binding) => (
            <SecretValueField
              label="Value"
              help={HELP.value}
              value={String(binding.value ?? '')}
              onChange={binding.onChange}
              onBlur={binding.onBlur}
              error={binding.error}
            />
          ),
        }}
        onSubmit={(body) => create.mutate({ body })}
      />
    </section>
  );
}
