import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { z } from 'zod';
import { Button } from '../../components/ui/button.js';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card.js';
import { Field } from '../../form/Field.js';
import { HodorForm } from '../../form/HodorForm.js';
import { SelectField } from '../../form/SelectField.js';
import { TextField } from '../../form/TextField.js';
import { useHodorForm } from '../../form/useHodorForm.js';
import { tsr } from '../../tsr.js';
import { CapabilityPicker } from './CapabilityPicker.js';
import { copyableRoles, filterGroups, mergeCapabilities } from './capabilityGrouping.js';

// Create/edit a role as a proper hodor form: the engine owns validation
// timing and server-error mapping; the grouped capability picker composes
// the Field chrome as a one-off control. The copy-from-role and filter
// rows are form CONTROLS (they steer the picker), not form data. Writes
// are superuser-only — the API answers 403 for anyone else (and superuser
// roles themselves are immutable via the API).

const roleSchema = z.object({
  name: z.string().min(1, 'Name the role').max(100),
  capabilities: z.array(z.string()),
});

interface RoleRow {
  id: number;
  name: string;
  capabilities: string[];
}

export function RoleForm() {
  const { id } = useParams();
  const isEdit = id !== undefined;

  const groups = tsr.roles.listCapabilities.useQuery({ queryKey: ['capabilities'] });
  const roles = tsr.roles.list.useQuery({ queryKey: ['roles'], queryData: { query: {} } });
  const items = (roles.data?.body.items ?? []) as RoleRow[];
  const existing = isEdit ? items.find((role) => role.id === Number(id)) : undefined;

  if (groups.isPending || roles.isPending) return <p>Loading…</p>;
  if (groups.isError)
    return (
      <p role="alert" className="text-sm text-destructive">
        Could not load capabilities.
      </p>
    );
  if (isEdit && !existing)
    return (
      <p role="alert" className="text-sm text-destructive">
        Role not found.
      </p>
    );

  return (
    <RoleFormInner
      key={id ?? 'new'}
      groups={groups.data.body.groups}
      roles={items}
      existing={existing}
      editId={isEdit ? Number(id) : undefined}
    />
  );
}

function RoleFormInner({
  groups,
  roles,
  existing,
  editId,
}: {
  groups: Parameters<typeof filterGroups>[0];
  roles: RoleRow[];
  existing: RoleRow | undefined;
  editId: number | undefined;
}) {
  const navigate = useNavigate();
  const isEdit = editId !== undefined;
  const [filter, setFilter] = useState('');
  const [copyFrom, setCopyFrom] = useState('');
  const [copyNote, setCopyNote] = useState<string | null>(null);

  const done = () => void navigate('/roles');
  const create = tsr.roles.create.useMutation({ onSuccess: done });
  const update = tsr.roles.update.useMutation({ onSuccess: done });

  const form = useHodorForm({
    schema: roleSchema,
    entity: 'Role',
    defaults: {
      name: existing?.name ?? '',
      capabilities: existing ? existing.capabilities.filter((key) => key !== '*') : [],
    },
    onSubmit: async (value) => {
      const body = { name: value.name.trim(), capabilities: value.capabilities };
      if (isEdit) await update.mutateAsync({ params: { id: editId }, body });
      else await create.mutateAsync({ body });
    },
    serverError: create.error ?? update.error ?? undefined,
  });
  const capabilities = form.bind('capabilities');

  const copyable = copyableRoles(roles, editId);
  const addFromRole = () => {
    const source = copyable.find((role) => String(role.id) === copyFrom);
    if (!source) return;
    const next = mergeCapabilities(new Set(capabilities.value), source.capabilities);
    const added = next.size - capabilities.value.length;
    capabilities.onChange([...next].sort());
    setCopyNote(
      added > 0
        ? `Added ${added} capabilit${added === 1 ? 'y' : 'ies'} from ${source.name}.`
        : `${source.name} adds nothing new.`,
    );
    setCopyFrom('');
  };

  const visible = filterGroups(groups, filter);

  return (
    <div className="mx-auto max-w-2xl">
      <Card>
        <CardHeader>
          <CardTitle>{isEdit ? `Edit role: ${existing?.name ?? ''}` : 'New role'}</CardTitle>
        </CardHeader>
        <CardContent>
          <HodorForm
            form={form}
            submitLabel={isEdit ? 'Save changes' : 'Create role'}
            onCancel={done}
          >
            <TextField label="Name" {...form.bind('name')} />
            <Field label="Capabilities" error={capabilities.error}>
              {() => (
                <div className="grid gap-1.5">
                  {copyable.length > 0 ? (
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="w-56">
                        <SelectField
                          value={copyFrom}
                          onChange={setCopyFrom}
                          placeholder="Copy from role…"
                          options={copyable.map((role) => ({
                            value: String(role.id),
                            label: role.name,
                          }))}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={addFromRole}
                        disabled={copyFrom === ''}
                      >
                        Add its capabilities
                      </Button>
                      {copyNote && (
                        <span className="text-sm text-muted-foreground">{copyNote}</span>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No other role has capabilities to copy.
                    </p>
                  )}
                  <TextField
                    type="search"
                    placeholder="Filter capabilities…"
                    value={filter}
                    onChange={setFilter}
                    onBlur={() => {}}
                    error={undefined}
                  />
                  {/* Fixed-height viewport: the grouped picker grows with the app's
                      capability surface — it scrolls here instead of stretching the form. */}
                  <div className="max-h-96 overflow-y-auto rounded-md border border-border p-3">
                    {visible.length === 0 && filter.trim() !== '' ? (
                      <p className="text-sm text-muted-foreground">
                        No capabilities match “{filter.trim()}”.
                      </p>
                    ) : (
                      <CapabilityPicker
                        groups={visible}
                        value={capabilities.value}
                        onChange={capabilities.onChange}
                      />
                    )}
                  </div>
                </div>
              )}
            </Field>
          </HodorForm>
        </CardContent>
      </Card>
    </div>
  );
}
