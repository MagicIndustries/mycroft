/**
 * Identity's domain events (the providers.md convention: a module exports
 * its event interface; the app's AppEvents extends it in events.ts).
 *
 * 'auth.logout' — `id` is the user whose session(s) just ended: single
 * logout and password reset (which revokes every session) both emit it.
 * The sockets gateway's revocation hook rides it (core ≥ 3.1.0):
 *   revokeOn: { event: 'auth.logout', user_id: (p) => p.id }
 */
export interface AuthEvents {
  'auth.logout': { id: number };
}
