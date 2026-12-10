// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useEffect } from 'react';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { socket } from '../socket.js';

/**
 * Subscribes to a live-push channel (see socket.ts / server/src/sockets.ts)
 * and invalidates the given react-query keys whenever any of the named
 * events arrives — the socket is purely a "something changed, go refetch"
 * signal here, not a source of truth to merge payloads from. Pass
 * `channel: null` for an unscoped event (delivered to every authorized
 * connection with no subscribe needed, e.g. an app-wide changelog feed).
 *
 * `events`/`queryKeys` are expected stable across renders (module-level
 * arrays or literals) — this only re-subscribes when `channel` changes.
 * Listing them as effect dependencies would force every call site to
 * useMemo two arrays for no real benefit.
 *
 *   const KEYS = [['benchRun', setId]];
 *   const EVENTS = ['benchRun.progress', 'benchRun.finished'];
 *   useLiveInvalidate(`benchRun:${setId}`, EVENTS, KEYS);
 */
export function useLiveInvalidateBase(
  channel: string | null,
  events: string[],
  queryKeys: QueryKey[],
): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    const live = socket();
    if (channel) live.subscribe(channel);
    const offs = events.map((name) =>
      live.on(name, () => {
        for (const key of queryKeys) void queryClient.invalidateQueries({ queryKey: key });
      }),
    );
    return () => {
      for (const off of offs) off();
      if (channel) live.unsubscribe(channel);
    };
    // events/queryKeys are documented as stable per call site — see above.
  }, [channel, queryClient]);
}
