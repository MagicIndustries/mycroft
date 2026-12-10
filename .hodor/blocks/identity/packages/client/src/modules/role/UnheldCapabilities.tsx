// Owned forever — hodor never touches this file. Every import site uses
// these names, so overriding here wins everywhere.
//
// The report a capability-gated nav makes necessary
// (registry .scratch/capability-gated-nav/05).
//
// Before nav gating, a capability nobody held was VISIBLY broken: the link
// was there, you clicked it, and a list said something unhelpful. After
// gating, the link is simply absent — indistinguishable, to the author who
// just generated the model, from a generation that failed. Hiding the link
// raises the bar on reporting the gap somewhere else, and this is that
// somewhere: in the role admin, where it is fixed.
//
// `hodor check` and `hodor sync` cannot do this job. They are static — file
// grammar and import graph, no database — and grants are rows.
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { tsr } from '../../tsr.js';
import { useActor } from '../auth/Guarded.js';

/** The count for a nav badge. 0 while loading, so nothing flashes. */
export function useUnheldCapabilityCount(): number {
  const report = tsr.roles.unheldCapabilities.useQuery({ queryKey: ['capabilities', 'unheld'] });
  return report.data?.status === 200 ? report.data.body.unheld.length : 0;
}

export function UnheldCapabilities() {
  const actor = useActor();
  const superuser = actor?.all === true;
  const report = tsr.roles.unheldCapabilities.useQuery({ queryKey: ['capabilities', 'unheld'] });
  const roles = tsr.roles.list.useQuery({ queryKey: ['roles'], queryData: { query: {} } });
  const body = report.data?.status === 200 ? report.data.body : undefined;

  if (report.isPending || !body) return null;
  if (body.unheld.length === 0 && body.reserved.length === 0) {
    // The healthy thing, said out loud — an empty section that renders
    // nothing leaves you wondering whether it ran.
    return (
      <p className="text-sm text-muted-foreground">Every declared capability is held by a role.</p>
    );
  }

  return (
    <section className="grid gap-4">
      {body.unheld.length > 0 ? (
        <div className="grid gap-2">
          <h2 className="text-sm font-semibold text-foreground">
            Held by no role ({body.unheld.length})
          </h2>
          <p className="text-xs text-muted-foreground">
            Declared, registered, and granted to nobody — so the screens behind them are invisible
            to everyone but a superuser.
            {superuser ? null : ' Granting is a superuser action; ask one to close these.'}
          </p>
          <ul className="grid gap-1">
            {body.unheld.map((key) => (
              <li key={key} className="flex items-center gap-3 text-sm">
                <code className="font-mono text-xs">{key}</code>
                {superuser ? (
                  <GrantControl
                    capability={key}
                    roles={roles.data?.status === 200 ? roles.data.body.items : []}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {body.reserved.length > 0 ? (
        <div className="grid gap-1">
          <h2 className="text-sm font-semibold text-muted-foreground">
            Reserved for superusers ({body.reserved.length})
          </h2>
          <p className="text-xs text-muted-foreground">
            Held by no role on purpose — declared
            <code className="mx-1 font-mono">reserved</code> on the action itself, or listed in
            <code className="mx-1 font-mono">packages/shared/src/capabilityGrants.ts</code>. Listed
            apart so a deliberate choice never reads as a permanent defect.
          </p>
          <ul className="flex flex-wrap gap-2">
            {body.reserved.map((key) => (
              <li key={key}>
                <code className="font-mono text-xs text-muted-foreground">{key}</code>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

/**
 * Grant one capability to one role, from here.
 *
 * "A click, not a search" is the requirement: the alternative is opening the
 * role form and hunting the key in the picker, which is how a gap stays open
 * even once someone knows about it. Writes are superuser-only, so this is
 * rendered only for a '*' holder — the report itself is visible to anyone who
 * can read roles, because the person who hits the gap usually is not a
 * superuser.
 */
function GrantControl({
  capability,
  roles,
}: {
  capability: string;
  roles: Array<{ id: number; name: string; capabilities: string[] }>;
}) {
  const [roleId, setRoleId] = useState('');
  // react-query's own client, NOT `tsr.useQueryClient()`. That one reads a
  // context only `tsr.ReactQueryProvider` supplies, and it THROWS when the
  // provider is absent — which unmounts the tree and leaves this whole screen
  // blank rather than degrading. An app is not required to mount that
  // provider: the template ships `main.tsx` with only `QueryClientProvider`
  // and a comment saying to add the other one when contracts arrive, so
  // "absent" is the default state, not a misconfiguration.
  //
  // Nothing here needs the tsr flavour. The calls below are
  // `invalidateQueries({ queryKey })`, which is react-query's own API, and
  // route-slice hooks like `tsr.roles.update.useMutation()` do not read that
  // context at all — only `tsr.useQueryClient()` does. So this is a drop-in
  // that costs nothing and removes a provider requirement from the block.
  const utils = useQueryClient();
  const update = tsr.roles.update.useMutation();
  const grantable = roles.filter((role) => !role.capabilities.includes('*'));

  return (
    <span className="flex items-center gap-2">
      <select
        aria-label={`Grant ${capability} to a role`}
        className="rounded-md border border-field-border bg-field-bg px-2 py-1 text-xs"
        value={roleId}
        onChange={(e) => setRoleId(e.target.value)}
      >
        <option value="">Grant to…</option>
        {grantable.map((role) => (
          <option key={role.id} value={String(role.id)}>
            {role.name}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="rounded-md border border-border px-2 py-1 text-xs disabled:opacity-50"
        disabled={roleId === '' || update.isPending}
        onClick={() => {
          const role = grantable.find((r) => String(r.id) === roleId);
          if (!role) return;
          update.mutate(
            {
              params: { id: role.id },
              // The whole capability set, because that is the contract's
              // shape: it replaces rather than patches.
              body: { name: role.name, capabilities: [...role.capabilities, capability] },
            },
            {
              onSuccess: () => {
                void utils.invalidateQueries({ queryKey: ['roles'] });
                void utils.invalidateQueries({ queryKey: ['capabilities', 'unheld'] });
              },
            },
          );
        }}
      >
        Grant
      </button>
    </span>
  );
}
