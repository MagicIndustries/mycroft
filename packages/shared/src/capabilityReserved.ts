import type { CapabilityGroup } from '@hodor/core/capabilities';
import { capabilityGroups } from './capabilities.gen.js';
import { reservedCapabilities } from './capabilityGrants.js';

/**
 * Capabilities held by no role **on purpose** — reserved for `'*'` holders —
 * from both places that can be said.
 *
 * The declaration is the better home: `defineCapabilities` carries
 * `reserved: true` on the action itself (core >= 3.13.0), so the fact moves
 * with the action or not at all. A key named in a separate list is a string
 * nothing checks — rename the action and the entry survives, describing a
 * capability that no longer exists, inside the very report whose job is to
 * notice capabilities nobody holds.
 *
 * The app-level list (`capabilityGrants.ts`) came first and stays a
 * **fallback**, not a replacement: an app that has not migrated keeps
 * working, and a key named in both is listed once. It can be dropped once
 * nothing declares reserved keys that way.
 */
export function unionReserved(
  // The real group type, not a structural `{ reserved?: ... }`: that is a weak
  // type, and TypeScript rejects a CapabilityGroup from a core older than
  // 3.13.0 against it with "no properties in common" — a confusing error for
  // a genuine version mismatch. Naming the type makes the coreRange the thing
  // that fails, which is what actually needs fixing.
  groups: readonly CapabilityGroup[],
  appList: readonly string[],
): string[] {
  return [...new Set([...groups.flatMap((group) => group.reserved ?? []), ...appList])];
}

/** The app's reserved keys, resolved once from both sources. */
export const reservedCapabilityKeys: readonly string[] = unionReserved(
  capabilityGroups,
  reservedCapabilities,
);
