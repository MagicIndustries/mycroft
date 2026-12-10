/**
 * A windowed in-memory throttle (per process — a multi-instance deployment
 * wants this behind the PubSub/Redis seam instead; the interface won't
 * change). Keys are whatever the caller counts by, e.g. an email address.
 */
export function createThrottle(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>();

  function recent(key: string): number[] {
    const cutoff = Date.now() - windowMs;
    const kept = (hits.get(key) ?? []).filter((at) => at > cutoff);
    if (kept.length > 0) hits.set(key, kept);
    else hits.delete(key);
    return kept;
  }

  return {
    check(key: string): boolean {
      return recent(key).length < limit;
    },
    hit(key: string): void {
      hits.set(key, [...recent(key), Date.now()]);
    },
    clear(key: string): void {
      hits.delete(key);
    },
  };
}
