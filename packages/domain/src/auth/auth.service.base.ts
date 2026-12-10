// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { createHash, randomBytes } from 'node:crypto';
import { hashPassword, verifyPassword } from './passwords.js';
import { TooManyRequests, Unauthorized, env, type Actor } from '@hodor/core';
import { db } from '#db';
import { mail } from '#providers';
import { events } from '#events';
import { userRepository } from '../user/user.repository.js';
import { userService } from '../user/user.service.js';
import { roleRepository } from '../role/role.repository.js';
import { sessionRepository } from './session.repository.js';
import { passwordResetRepository } from './password-reset.repository.js';
import { authCodeRepository } from './auth-code.repository.js';
import { createThrottle } from './throttle.js';

/**
 * Create a seeded account that audits itself into existence: the row is
 * stamped with its own id, and that id is the actor for every write the seed
 * makes after it.
 *
 * Nothing else can stamp it. Before the first account exists there is no user
 * to name, and a made-up id (the `{ id: 1 }` this replaced) is right only
 * while the first insert happens to get id 1: wrong after a restore or a
 * deleted user, and a foreign-key failure on any table whose audit stamps
 * are keyed to `user` (hodor-registry identity-keyed-audit/01). The row's
 * own id is unknown until the insert, so it goes in under `unborn` and is
 * re-stamped in the same transaction. `unborn` never outlives it, and it is
 * why `user`'s own stamp is not a foreign key (see user.table.ts).
 */
async function bootstrapUser(
  email: string,
  password: string,
  patch: { isLocked?: boolean } = {},
): Promise<{ user_id: number; actor: Actor }> {
  const unborn: Actor = { id: 0, can: () => false };
  const user_id = await db.transaction(async () => {
    const passwordHash = await hashPassword(password);
    const row = await userRepository.create({ email, passwordHash }, unborn);
    await userRepository.update(row.id, patch, { id: row.id, can: () => false });
    return row.id;
  });
  // After the commit, so a rolled-back seed announces nothing.
  await events.emit('user.created', { id: user_id, actor: user_id });
  return { user_id, actor: { id: user_id, can: () => true } };
}

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const RESET_TTL_MS = 60 * 60 * 1000; // 1 hour
const SSO_CODE_TTL_MS = 60 * 1000; // one minute: a redirect, not a credential store

// Per-process (see throttle.ts). Login counts FAILURES — success forgives;
// forgot counts every request per submitted address, existing or not.
const loginThrottle = createThrottle(5, 15 * 60 * 1000);
const forgotThrottle = createThrottle(3, 60 * 60 * 1000);

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

/**
 * Mints a bearer session for a user — the one place session tokens are
 * created, so every login-equivalent flow (password login, SSO redeem, a
 * dependent block's own "log this user in" moment, e.g. invites' accept
 * flow) shares the same TTL and hashing instead of each hand-rolling it
 * (and each needing its own copy of SESSION_TTL_MS, which is private to
 * this file on purpose — this function is the seam, not the constant).
 */
async function mintSession(
  userId: number,
  actor: Actor,
): Promise<{ token: string; user_id: number }> {
  const token = randomBytes(32).toString('hex');
  await sessionRepository.create(
    {
      user_id: userId,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    },
    actor,
  );
  return { token, user_id: userId };
}

/** Surface overlay (user.table.ts): additive-only '<name>:access' grants beyond role. */
function surfaceGrants(surfaces: readonly string[]): string[] {
  return surfaces.map((surface) => `${surface}:access`);
}

export const authServiceBase = {
  /**
   * Email + password → opaque bearer token, or null. Wrong password, unknown
   * email, and locked account are indistinguishable to the caller — the
   * controller turns null into a single 401.
   */
  async login(email: string, password: string): Promise<{ token: string; user_id: number } | null> {
    if (!loginThrottle.check(email)) throw new TooManyRequests();
    const user = await userRepository.findOne({ email });
    if (!user) {
      loginThrottle.hit(email);
      return null;
    }
    const matches = await verifyPassword(user.passwordHash, password);
    if (!matches || user.isLocked) {
      loginThrottle.hit(email);
      return null;
    }
    loginThrottle.clear(email);

    // The session is the user's own doing: they are the acting user.
    const actor: Actor = { id: user.id, can: () => false };
    return mintSession(user.id, actor);
  },

  mintSession,

  /** The client's UI-gating source: identity + resolved capability set (role + surface overlay). */
  async me(actorId: number) {
    const user = await userRepository.findById(actorId);
    if (!user) return null;
    // Every role open right now, unioned. Resolved at the moment of the
    // question rather than at login: a role revoked mid-session stops
    // answering yes on the next request, which is the whole point of a
    // validity range.
    const names = await roleRepository.permissionNamesForUser(user.id, new Date());
    const granted = new Set([...names, ...surfaceGrants(user.surfaces)]);
    return {
      id: user.id,
      email: user.email,
      capabilities: [...granted].filter((name) => name !== '*').sort(),
      all: granted.has('*'),
    };
  },

  async logout(token: string): Promise<void> {
    const found = await sessionRepository.findValidByTokenHash(sha256(token), new Date());
    await sessionRepository.removeByTokenHash(sha256(token));
    // Revocation fan-out (auth.events.ts): sockets and any other listener
    // learn the session ended. Emitted only for a live session — a stale
    // token has nothing to revoke.
    if (found) await events.emit('auth.logout', { id: found.user_id });
  },

  /**
   * The Actor resolver the server wires into createServer: token → session →
   * user → role permissions + surface overlay, closed over by can(). Null
   * for anything invalid.
   */
  async actorFromToken(token: string): Promise<Actor | null> {
    const found = await sessionRepository.findValidByTokenHash(sha256(token), new Date());
    if (!found) return null;
    const user = await userRepository.findById(found.user_id);
    if (!user || user.isLocked) return null;
    const names = await roleRepository.permissionNamesForUser(user.id, new Date());
    const granted = new Set([...names, ...surfaceGrants(user.surfaces)]);
    return {
      id: user.id,
      can: (permission: string) => granted.has('*') || granted.has(permission),
    };
  },

  /**
   * Mail a single-use reset token (1-hour expiry; only its hash is stored).
   * Null for unknown emails — the HTTP edge answers 204 either way, so the
   * API never confirms an address. The returned token is for programmatic
   * use and tests only; controllers must discard it.
   */
  async requestPasswordReset(email: string): Promise<{ token: string } | null> {
    if (!forgotThrottle.check(email)) throw new TooManyRequests();
    forgotThrottle.hit(email);
    const user = await userRepository.findOne({ email });
    if (!user) return null;
    const token = randomBytes(32).toString('hex');
    const actor: Actor = { id: user.id, can: () => false };
    await passwordResetRepository.create(
      user.id,
      sha256(token),
      new Date(Date.now() + RESET_TTL_MS),
      actor,
    );
    // Read through core's env helper, not `process.env[...] ?? default`.
    //
    // `??` treats only undefined and null as absent, and an EMPTY STRING is
    // exactly what a deploy delivers for an unset variable through the
    // `${VAR:-}` passthrough that compose files in this ecosystem are written
    // with — including the one the `deploy` block ships. With `APP_URL` unset
    // that way, `base` was `''` and the reset mail went out carrying
    // `/reset?token=…`: a link with no host, silently, in exactly the
    // environment where having a default was the whole point.
    //
    // `env.str` collapses empty to absent before applying the fallback, so the
    // default this block DECLARES in block.json is the default it applies.
    // See hodor `.scratch/env-declarations/issues/04`.
    const base = env.str('APP_URL', 'http://localhost:5173');
    await mail.send({
      from: env.str('MAIL_FROM', 'noreply@localhost'),
      to: user.email,
      subject: 'Reset your password',
      text: `Reset your password within the hour:\n${base}/reset?token=${token}`,
    });
    return { token };
  },

  /** Burns the token, sets the password, and revokes every session. */
  async resetPassword(token: string, password: string): Promise<void> {
    const found = await passwordResetRepository.findValidByTokenHash(sha256(token), new Date());
    if (!found) throw new Unauthorized();
    const actor: Actor = { id: found.user_id, can: () => false };
    await passwordResetRepository.markUsed(found.id, actor);
    await userService.setPassword(found.user_id, password, actor);
    await sessionRepository.removeAllForUser(found.user_id);
    await events.emit('auth.logout', { id: found.user_id });
  },

  /**
   * Bootstrap the first admin: the user, then the 'Superuser' role, '*'
   * permission, their grant and the assignment — idempotent on the email.
   * The user comes first so the admin audits itself into existence and
   * stamps everything after it (bootstrapUser).
   */
  async seedAdmin(email: string, password: string): Promise<{ created: boolean; user_id: number }> {
    const existing = await userRepository.findOne({ email });
    if (existing) return { created: false, user_id: existing.id };

    const { user_id, actor } = await bootstrapUser(email, password);
    const adminRole =
      (await roleRepository.findByName('Superuser')) ??
      (await roleRepository.create('Superuser', actor));
    const permission_id = await roleRepository.findOrCreatePermission('*', actor);
    await roleRepository.grant(adminRole.id, permission_id, actor);
    // The role is an assignment now, not a column, so seeding is two steps.
    await roleRepository.grantRole(user_id, adminRole.id, actor);
    return { created: true, user_id };
  },

  /**
   * Seed the System user (Hodor data rules): the non-request actor that
   * consumers, seeds and schedulers stamp their writes with. Idempotent on
   * the email (a real-shaped address — contract schemas validate z.email()). The account is locked (it can never log in), its password is
   * random and discarded, and its 'system' role grants nothing — authority
   * comes from createSystemActor(user_id), not from permissions.
   */
  async seedSystem(
    email = 'system@hodor.internal',
  ): Promise<{ created: boolean; user_id: number }> {
    const existing = await userRepository.findOne({ email });
    if (existing) return { created: false, user_id: existing.id };

    // Locked from its first commit: there is never a moment it could log in.
    const { user_id, actor } = await bootstrapUser(email, randomBytes(32).toString('hex'), {
      isLocked: true,
    });
    const systemRole =
      (await roleRepository.findByName('system')) ?? (await roleRepository.create('system', actor));
    await roleRepository.grantRole(user_id, systemRole.id, actor);
    return { created: true, user_id };
  },

  /**
   * Cross-surface SSO, mint half: a short-lived single-use handoff code for
   * the caller's own identity, carried between surfaces in a URL fragment
   * (never sent to a server). Identity transfers; authority doesn't — the
   * target surface's door still gates on capability.
   */
  async createSsoCode(actor: Actor): Promise<{ code: string }> {
    const code = randomBytes(32).toString('hex');
    await authCodeRepository.create(
      actor.id,
      sha256(code),
      new Date(Date.now() + SSO_CODE_TTL_MS),
      actor,
    );
    return { code };
  },

  /**
   * Redeem half: burn the code and mint a fresh session for its user — the
   * source surface's bearer token never travels. Null for anything invalid
   * (unknown, expired, used, locked user); the controller answers 401. The
   * code burns even when redemption is refused.
   */
  async redeemSsoCode(code: string): Promise<{ token: string; user_id: number } | null> {
    const found = await authCodeRepository.findValidByCodeHash(sha256(code), new Date());
    if (!found) return null;
    const actor: Actor = { id: found.user_id, can: () => false };
    await authCodeRepository.markUsed(found.id, actor);
    const user = await userRepository.findById(found.user_id);
    if (!user || user.isLocked) return null;
    return mintSession(user.id, actor);
  },
};
