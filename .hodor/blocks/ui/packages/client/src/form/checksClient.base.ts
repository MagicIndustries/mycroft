// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { tsrOptions, useAuth } from '../auth.js';
import type { CheckResult } from './useHodorForm.js';

/**
 * The client half of the checks recipe (docs: forms, recipes): build a
 * HodorForm `checks` entry for a generated checks route. The path is
 * relative to the app's API base (tsrOptions.baseUrl), authorized with the
 * signed-in token:
 *
 *   checks={{ slug: makeCheck('/posts/checks/slug', () => (isEdit ? id : undefined)) }}
 */
export function makeCheckBase(
  path: string,
  excludeId?: () => number | undefined,
): (value: unknown) => Promise<CheckResult> {
  return async (value) => {
    const params = new URLSearchParams({ value: String(value ?? '') });
    const exclude = excludeId?.();
    if (exclude !== undefined) params.set('excludeId', String(exclude));
    const token = useAuth.getState().token;
    const response = await fetch(`${tsrOptions.baseUrl}${path}?${params}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) return { ok: true }; // never block typing on transport trouble
    return (await response.json()) as CheckResult;
  };
}
