// Grouped capability checkboxes for the role form — a thin adapter over
// the ui kit's GroupedChecks (tri-state group headers, ui ≥ 0.14.0): this
// file maps capability grammar onto the kit's generic group shape and
// keeps the block's public face. The pure capability rules stay in
// capabilityGrouping.ts. Controlled; owned — extend or replace freely.
import { GroupedChecks } from '../../form/GroupedCheckboxField.js';
import type { CheckGroup } from '../../form/groupedSelection.js';
import { groupKeys, type CapabilityGroupLike } from './capabilityGrouping.js';

export interface CapabilityPickerProps {
  /** From GET /capabilities (the app's capabilities.gen.ts groups). */
  groups: CapabilityGroupLike[];
  /** The role's granted keys. */
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}

/** 'post' + { read: 'see posts' } → { key: 'post:read', label: 'read', help: 'see posts' }. */
function toCheckGroup(group: CapabilityGroupLike): CheckGroup {
  return {
    id: group.id,
    title: group.title,
    items: groupKeys(group).map((key) => {
      const action = key.slice(group.id.length + 1);
      return { key, label: action, help: group.actions[action] ?? '' };
    }),
  };
}

export function CapabilityPicker({ groups, value, onChange, disabled }: CapabilityPickerProps) {
  if (groups.length === 0) return <p>No capabilities declared.</p>;
  return (
    <GroupedChecks
      groups={groups.map(toCheckGroup)}
      value={value}
      onChange={onChange}
      disabled={disabled}
    />
  );
}
