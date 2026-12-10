// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).

/**
 * GroupedCheckboxField's selection rules — the CapabilityPicker mechanism
 * generalized (grouped keys, tri-state headers, filtering), pure so the
 * rules are tested without a DOM. Groups carry full keys; nothing here
 * knows about capability grammar.
 */

export interface CheckGroupItem {
  /** The full selectable key ('post:read', 'flag.beta'). */
  key: string;
  label: string;
  help?: string;
}

export interface CheckGroup {
  id: string;
  title: string;
  items: ReadonlyArray<CheckGroupItem>;
}

/** The heading checkbox's state: none / some (indeterminate) / all. */
export function groupCheckStateBase(
  selected: ReadonlySet<string>,
  group: CheckGroup,
): 'none' | 'some' | 'all' {
  const chosen = group.items.filter((item) => selected.has(item.key)).length;
  if (chosen === 0) return 'none';
  return chosen === group.items.length ? 'all' : 'some';
}

export function toggleKeyBase(selected: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(selected);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

/** Heading toggle: everything on unless already all on — then everything off. */
export function toggleCheckGroupBase(
  selected: ReadonlySet<string>,
  group: CheckGroup,
): Set<string> {
  const next = new Set(selected);
  const all = groupCheckStateBase(selected, group) === 'all';
  for (const item of group.items) {
    if (all) next.delete(item.key);
    else next.add(item.key);
  }
  return next;
}

/**
 * Case-insensitive filter: a query matching a group's title or id keeps the
 * whole group; otherwise only items whose key, label, or help match stay.
 * Selection is never disturbed — hidden keys remain selected.
 */
export function filterCheckGroupsBase(
  groups: ReadonlyArray<CheckGroup>,
  query: string,
): CheckGroup[] {
  const q = query.trim().toLowerCase();
  if (q === '') return [...groups];
  return groups.flatMap((group) => {
    if (group.title.toLowerCase().includes(q) || group.id.toLowerCase().includes(q)) {
      return [group];
    }
    const items = group.items.filter(
      (item) =>
        item.key.toLowerCase().includes(q) ||
        item.label.toLowerCase().includes(q) ||
        (item.help?.toLowerCase().includes(q) ?? false),
    );
    return items.length > 0 ? [{ ...group, items }] : [];
  });
}
