import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { z } from 'zod';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card.js';
import { HodorForm } from '../../form/HodorForm.js';
import { PasswordField } from '../../form/PasswordField.js';
import { RefField } from '../../form/RefField.js';
import { TextField } from '../../form/TextField.js';
import { useHodorForm } from '../../form/useHodorForm.js';
import { tsr } from '../../tsr.js';
import { useCan } from '../auth/Guarded.js';

// Create: email + password + a starting role. Edit: email via update, and
// the roles as a SET — a person can hold several (identity >= 0.35.0), so
// editing diffs the boxes against what they hold and sends one grant or
// revoke per change. Sending the whole set would make two admins editing at
// once silently undo each other.
//
// A new user is given exactly one role to start with, because a user holding
// none has no capabilities at all and would be created unable to do anything.
// through its own endpoint (user:assign-role, subset-ruled) — the ref is
// disabled without that capability. Proper hodor form: the engine owns
// validation timing and server-error mapping.

const baseSchema = z.object({
  email: z.email('Enter an email address'),
});
// `role_id` is required on CREATE only: a new user must start with one, or
// the account is made unable to do anything. Editing manages the set through
// its own endpoint, so requiring it here would refuse every save on a form
// that no longer asks the question.
const createSchema = baseSchema.extend({
  password: z.string().min(12, 'At least 12 characters'),
  role_id: z
    .number()
    .int()
    .nullable()
    .refine((value): boolean => value !== null, 'Pick a role'),
});
const editSchema = baseSchema.extend({
  password: z.string(),
  role_id: z.number().int().nullable(),
});

export function UserForm() {
  const { id } = useParams();
  const isEdit = id !== undefined;
  const existing = tsr.users.get.useQuery({
    queryKey: ['users', id],
    queryData: { params: { id: Number(id) } },
    enabled: isEdit,
  });
  const roles = tsr.roles.list.useQuery({ queryKey: ['roles'], queryData: { query: {} } });

  if ((isEdit && existing.isPending) || roles.isPending) return <p>Loading…</p>;
  const row = existing.data?.status === 200 ? existing.data.body : undefined;
  if (isEdit && !row)
    return (
      <p role="alert" className="text-sm text-destructive">
        User not found.
      </p>
    );

  return (
    <UserFormInner
      key={id ?? 'new'}
      editId={isEdit ? Number(id) : undefined}
      existing={row}
      roles={
        (roles.data?.body.items ?? []) as Array<{
          id: number;
          name: string;
          capabilities: string[];
        }>
      }
    />
  );
}

function UserFormInner({
  editId,
  existing,
  roles,
}: {
  editId: number | undefined;
  existing: { email: string } | undefined;
  roles: Array<{ id: number; name: string; capabilities: string[] }>;
}) {
  const navigate = useNavigate();
  const isEdit = editId !== undefined;
  const canAssign = useCan('user:assign-role');

  const done = () => void navigate('/users');
  const create = tsr.users.create.useMutation();
  const update = tsr.users.update.useMutation();
  const assign = tsr.users.assignRole.useMutation();
  // What they hold now. Only asked when editing — a new user holds nothing.
  const held = tsr.users.roles.useQuery({
    queryKey: ['user-roles', editId],
    queryData: { params: { id: editId ?? 0 } },
    enabled: isEdit,
  });
  const heldIds = (held.data?.body ?? []).map((role) => role.id);
  const [checked, setChecked] = useState<number[] | null>(null);
  // Null until the held set arrives, so an unanswered query cannot read as
  // "holds nothing" and revoke everything on the first save.
  const selected = checked ?? heldIds;

  const form = useHodorForm({
    schema: isEdit ? editSchema : createSchema,
    entity: 'User',
    defaults: {
      email: existing?.email ?? '',
      password: '',
      // Only the create form asks for it; editing uses the checkbox set.
      role_id: null,
    },
    onSubmit: async (value) => {
      if (!isEdit) {
        const res = await create.mutateAsync({
          body: { email: value.email, password: value.password },
        });
        if (res.status !== 201) return;
        // The role is an assignment, so it is a second call — the same two
        // steps identity's own seeding takes.
        const assigned = await assign.mutateAsync({
          params: { id: res.body.id },
          body: { role_id: value.role_id as number, held: true },
        });
        if (assigned.status === 200) done();
        return;
      }
      const res = await update.mutateAsync({
        params: { id: editId },
        body: { email: value.email },
      });
      if (res.status !== 200) return;
      if (canAssign && held.isSuccess) {
        // One call per CHANGE, not per box: granting what they already hold
        // is a no-op the server would accept, but sending it would also mean
        // re-granting a role a second admin revoked a moment ago.
        const granting = selected.filter((id) => !heldIds.includes(id));
        const revoking = heldIds.filter((id) => !selected.includes(id));
        for (const role_id of [...granting, ...revoking]) {
          const assigned = await assign.mutateAsync({
            params: { id: editId },
            body: { role_id, held: granting.includes(role_id) },
          });
          if (assigned.status !== 200) return;
        }
      }
      done();
    },
    serverError: create.error ?? update.error ?? assign.error ?? undefined,
  });

  return (
    <div className="mx-auto max-w-lg">
      <Card>
        <CardHeader>
          <CardTitle>{isEdit ? `Edit user: ${existing?.email ?? ''}` : 'New user'}</CardTitle>
        </CardHeader>
        <CardContent>
          <HodorForm
            form={form}
            submitLabel={isEdit ? 'Save changes' : 'Create user'}
            onCancel={done}
          >
            <TextField label="Email" type="email" {...form.bind('email')} />
            {!isEdit && (
              <PasswordField
                label="Password (12+ characters)"
                autoComplete="new-password"
                {...form.bind('password')}
              />
            )}
            {isEdit ? (
              <fieldset className="space-y-2" disabled={!canAssign}>
                <legend className="text-sm font-medium">Roles</legend>
                <p className="text-xs text-muted-foreground">
                  A person can hold several. Capabilities are the union of them all — roles add to
                  each other and never take away.
                </p>
                {held.isPending ? (
                  <p className="text-sm text-muted-foreground">Loading roles…</p>
                ) : (
                  roles.map((role) => (
                    <label key={role.id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={selected.includes(role.id)}
                        onChange={(event) =>
                          setChecked(
                            event.target.checked
                              ? [...selected, role.id]
                              : selected.filter((id) => id !== role.id),
                          )
                        }
                      />
                      {role.name}
                      {role.capabilities.includes('*') ? ' (superuser)' : ''}
                    </label>
                  ))
                )}
              </fieldset>
            ) : (
              <RefField
                label="Starting role"
                placeholder="Pick a role"
                options={roles.map((role) => ({
                  id: role.id,
                  label: `${role.name}${role.capabilities.includes('*') ? ' (superuser)' : ''}`,
                }))}
                {...form.bind('role_id')}
              />
            )}
          </HodorForm>
        </CardContent>
      </Card>
    </div>
  );
}
