import { useNavigate, useParams } from 'react-router';
import { SecretRotateSchema, type SecretRotate } from '@app/shared/secret/secret.schemas.js';
import { PasswordField } from '../../form/PasswordField.js';
import { SchemaForm } from '../../ui/SchemaForm.js';
import { secretApi } from './secret.api.js';

// Replace a secret's value. Make the new credential at the service first,
// store it here, then revoke the old one there.

export function SecretRotateScreen() {
  const navigate = useNavigate();
  const { id } = useParams();
  const recordId = Number(id);
  const existing = secretApi.get.useQuery({
    queryKey: ['secret', recordId],
    queryData: { params: { id: recordId } },
  });
  const rotate = secretApi.rotate.useMutation({
    onSuccess: () => void navigate(`/secrets/${recordId}`),
  });

  if (existing.isPending) return <p>Loading…</p>;
  if (!existing.data?.body) return <p>Not found.</p>;

  return (
    <section className="max-w-xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Rotate {existing.data.body.name}</h1>
        <p className="text-sm text-muted-foreground">
          The new value replaces the old one here straight away. Anything already running with the
          old value keeps it until the old one is revoked at the service.
        </p>
      </header>
      <SchemaForm<SecretRotate>
        schema={SecretRotateSchema}
        entity="Secret"
        submitLabel="Replace the value"
        submitting={rotate.isPending}
        error={rotate.isError}
        serverError={rotate.error}
        overrides={{
          value: (binding) => (
            <PasswordField
              label="New value"
              required
              value={String(binding.value ?? '')}
              onChange={binding.onChange}
              onBlur={binding.onBlur}
              {...(binding.error ? { error: binding.error } : {})}
            />
          ),
        }}
        onSubmit={(body) => rotate.mutate({ params: { id: recordId }, body })}
      />
    </section>
  );
}
