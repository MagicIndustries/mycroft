// Group/selection rules for the role form's capability picker — pure so
// the rules are tested without a DOM. Owned: extend or replace freely.

/** Structural twin of core's CapabilityGroup (shared/capabilities.gen.ts). */
export interface CapabilityGroupLike {
  id: string;
  title: string;
  /** action → human description. */
  actions: Record<string, string>;
}

/** Every full key a group contributes ('post' + 'read' → 'post:read'). */
export function groupKeys(group: CapabilityGroupLike): string[] {
  return Object.keys(group.actions).map((action) => `${group.id}:${action}`);
}

/** The heading checkbox's state: none / some (indeterminate) / all. */
export function groupState(
  selected: ReadonlySet<string>,
  group: CapabilityGroupLike,
): 'none' | 'some' | 'all' {
  const keys = groupKeys(group);
  const chosen = keys.filter((key) => selected.has(key)).length;
  if (chosen === 0) return 'none';
  return chosen === keys.length ? 'all' : 'some';
}

export function toggleCapability(selected: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(selected);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

/** Heading toggle: everything on unless already all on — then everything off. */
export function toggleGroup(
  selected: ReadonlySet<string>,
  group: CapabilityGroupLike,
): Set<string> {
  const next = new Set(selected);
  const all = groupState(selected, group) === 'all';
  for (const key of groupKeys(group)) {
    if (all) next.delete(key);
    else next.add(key);
  }
  return next;
}

/**
 * Case-insensitive filter for the picker's search box. A query matching a
 * group's title or id keeps the whole group; otherwise only the actions
 * whose full key ('post:read') or description match stay. Selection state
 * is untouched — hidden keys remain granted.
 */
export function filterGroups(
  groups: readonly CapabilityGroupLike[],
  query: string,
): CapabilityGroupLike[] {
  const q = query.trim().toLowerCase();
  if (q === '') return [...groups];
  return groups.flatMap((group) => {
    if (group.title.toLowerCase().includes(q) || group.id.toLowerCase().includes(q)) {
      return [group];
    }
    const actions = Object.fromEntries(
      Object.entries(group.actions).filter(
        ([action, description]) =>
          `${group.id}:${action}`.toLowerCase().includes(q) ||
          description.toLowerCase().includes(q),
      ),
    );
    return Object.keys(actions).length > 0 ? [{ ...group, actions }] : [];
  });
}

/**
 * Union for the copy-from-role control: the source role's grants add to
 * the current selection. '*' never copies — it is not grantable through
 * the API (superuser roles come from seeding only).
 */
export function mergeCapabilities(
  selected: ReadonlySet<string>,
  granted: readonly string[],
): Set<string> {
  const next = new Set(selected);
  for (const key of granted) {
    if (key !== '*') next.add(key);
  }
  return next;
}

/**
 * The copy-from-role dropdown's options: roles holding at least one
 * grantable (non-'*') capability, minus the role being edited. Can
 * legitimately collapse to [] — editing the only copyable role — and the
 * form must say so instead of rendering a dead dropdown.
 */
export function copyableRoles<T extends { id: number; capabilities: readonly string[] }>(
  roles: readonly T[],
  editingId?: number,
): T[] {
  return roles.filter(
    (role) => role.capabilities.some((key) => key !== '*') && role.id !== editingId,
  );
}
