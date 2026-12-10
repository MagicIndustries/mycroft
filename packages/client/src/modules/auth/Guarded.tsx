import type { ReactNode } from 'react';
import { useAuth } from '../../auth.js';
import { tsr } from '../../tsr.js';

// Client-side capability gating (UX only — the server check is the
// enforcement). Backed by GET /auth/me via react-query, so every useCan
// and <Guarded> in the tree shares one cached fetch per session.

export function useActor() {
  const token = useAuth((s) => s.token);
  const me = tsr.auth.me.useQuery({
    queryKey: ['auth', 'me'],
    enabled: token !== null,
    staleTime: 5 * 60_000,
  });
  return me.data?.status === 200 ? me.data.body : null;
}

/** True when the signed-in actor holds the capability ('*' holders pass all). */
export function useCan(key: string): boolean {
  const actor = useActor();
  return actor !== null && (actor.all || actor.capabilities.includes(key));
}

/**
 * Checks a surface's `<name>:access` capability against ONE shared actor
 * fetch. For a per-surface checkbox list (e.g. batch-inviting onto several
 * clients), calling `useCan` in a loop would call a hook conditionally per
 * render — call `useActor()` once here and return a plain (non-hook)
 * predicate to test each surface name against. The surface overlay itself
 * (user.surfaces, merged into capabilities server-side) is what makes this
 * meaningful — see auth.service.base.ts's actorFromToken/me.
 */
export function useCanGrantSurface(): (name: string) => boolean {
  const actor = useActor();
  return (name: string) =>
    actor !== null && (actor.all || actor.capabilities.includes(`${name}:access`));
}

/** Hides an area of a page (or a route element) behind a capability. */
export function Guarded({
  cap,
  children,
  fallback = null,
}: {
  cap: string;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  return useCan(cap) ? children : fallback;
}
