import { createHash } from 'node:crypto';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import argon2 from 'argon2';

interface StoredSession {
  user_id: number;
  tokenHash: string;
  expiresAt: Date;
  auditUser_id: number;
}

const state = {
  users: [] as Array<{
    id: number;
    email: string;
    passwordHash: string;
    role_id: number;
    isLocked: boolean;
    surfaces: string[];
    auditUser_id?: number;
  }>,
  sessions: [] as StoredSession[],
  permissions: new Map<number, string[]>(),
};

vi.mock('../user/user.repository.js', () => ({
  userRepository: {
    findOne: vi.fn(async (where: { email?: string; id?: number }) =>
      state.users.find(
        (u) =>
          (where.email === undefined || u.email === where.email) &&
          (where.id === undefined || u.id === where.id),
      ),
    ),
    findById: vi.fn(async (id: number) => state.users.find((u) => u.id === id)),
    // Ids start past 1 on purpose: the seeds used to stamp a made-up id 1
    // and were right only when the first insert happened to get it.
    create: vi.fn(async (data: { email: string; passwordHash: string }, actor: { id: number }) => {
      const row = {
        id: state.users.length + 41,
        email: data.email,
        passwordHash: data.passwordHash,
        role_id: 0,
        isLocked: false,
        surfaces: [] as string[],
        auditUser_id: actor.id,
      };
      state.users.push(row);
      return row;
    }),
    update: vi.fn(async (id: number, patch: { isLocked?: boolean }, actor: { id: number }) => {
      const row = state.users.find((u) => u.id === id);
      if (row) Object.assign(row, patch, { auditUser_id: actor.id });
      return row;
    }),
  },
}));
vi.mock('#db', () => ({ db: { transaction: vi.fn(async (fn: () => unknown) => fn()) } }));
vi.mock('./session.repository.js', () => ({
  sessionRepository: {
    create: vi.fn(async (data: Omit<StoredSession, 'auditUser_id'>, actor: { id: number }) => {
      const row = { ...data, auditUser_id: actor.id };
      state.sessions.push(row);
      return row;
    }),
    findValidByTokenHash: vi.fn(async (tokenHash: string, now: Date) =>
      state.sessions.find((s) => s.tokenHash === tokenHash && s.expiresAt > now),
    ),
    removeByTokenHash: vi.fn(async (tokenHash: string) => {
      state.sessions = state.sessions.filter((s) => s.tokenHash !== tokenHash);
      return true;
    }),
    removeAllForUser: vi.fn(async (user_id: number) => {
      state.sessions = state.sessions.filter((s) => s.user_id !== user_id);
    }),
  },
}));
const roles: { rows: Array<{ id: number; name: string }>; grants: Array<[number, number]> } = {
  rows: [],
  grants: [],
};

/** Every actor id a seed's role writes were stamped with. */
const stamps: number[] = [];

vi.mock('../role/role.repository.js', () => ({
  roleRepository: {
    permissionNamesFor: vi.fn(async (role_id: number) => state.permissions.get(role_id) ?? []),
    // Assignments, mocked: `role_id` on the fixture is which role the user
    // holds open. The union across them is what the real query returns.
    permissionNamesForUser: vi.fn(async (user_id: number) => {
      const held = state.users.filter((u) => u.id === user_id).map((u) => u.role_id);
      const names = held.flatMap((role_id) => state.permissions.get(role_id) ?? []);
      return [...new Set(names)];
    }),
    grantRole: vi.fn(async (_user: number, _role: number, actor: { id: number }) => {
      stamps.push(actor.id);
    }),
    rolesForUser: vi.fn(async () => []),
    findByName: vi.fn(async (name: string) => roles.rows.find((r) => r.name === name)),
    create: vi.fn(async (name: string, actor: { id: number }) => {
      stamps.push(actor.id);
      const row = { id: roles.rows.length + 1, name };
      roles.rows.push(row);
      return row;
    }),
    findOrCreatePermission: vi.fn(async (_name: string, actor: { id: number }) => {
      stamps.push(actor.id);
      return 1;
    }),
    grant: vi.fn(async (role_id: number, permission_id: number, actor: { id: number }) => {
      stamps.push(actor.id);
      roles.grants.push([role_id, permission_id]);
    }),
  },
}));
const resets: {
  rows: Array<{
    id: number;
    user_id: number;
    tokenHash: string;
    expiresAt: Date;
    usedAt: Date | null;
  }>;
} = { rows: [] };
const outbox: Array<{ to: string; subject: string; text: string }> = [];

vi.mock('./password-reset.repository.js', () => ({
  passwordResetRepository: {
    create: vi.fn(async (user_id: number, tokenHash: string, expiresAt: Date) => {
      resets.rows.push({ id: resets.rows.length + 1, user_id, tokenHash, expiresAt, usedAt: null });
    }),
    findValidByTokenHash: vi.fn(async (tokenHash: string, now: Date) =>
      resets.rows.find((r) => r.tokenHash === tokenHash && r.expiresAt > now && r.usedAt === null),
    ),
    markUsed: vi.fn(async (id: number) => {
      const row = resets.rows.find((r) => r.id === id);
      if (row) row.usedAt = new Date();
    }),
  },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn(async () => {}) } }));
vi.mock('#providers', () => ({
  mail: {
    send: vi.fn(async (message: { to: string; subject: string; text: string }) => {
      outbox.push(message);
      return { id: `test-${outbox.length}` };
    }),
  },
}));

vi.mock('../user/user.service.js', () => ({
  userService: {
    setPassword: vi.fn(async (id: number, password: string) => {
      const row = state.users.find((u) => u.id === id);
      if (row) row.passwordHash = `reset:${password}`;
      return row;
    }),
    create: vi.fn(async (data: { email: string; role_id?: number }) => {
      const row = {
        id: state.users.length + 1,
        email: data.email,
        passwordHash: 'stubbed',
        role_id: data.role_id ?? 0,
        isLocked: false,
        surfaces: [] as string[],
      };
      state.users.push(row);
      return row;
    }),
  },
}));

import { authService } from './auth.service.js';
import { userService } from '../user/user.service.js';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

async function seedUser(overrides: Partial<(typeof state.users)[number]> = {}) {
  const passwordHash = await argon2.hash('correct horse battery', { type: argon2.argon2id });
  const row = {
    id: 1,
    email: 'a@b.co',
    passwordHash,
    role_id: 7,
    isLocked: false,
    surfaces: [] as string[],
    ...overrides,
  };
  state.users.push(row);
  return row;
}

beforeEach(() => {
  state.users = [];
  state.sessions = [];
  state.permissions = new Map([[7, ['todo:create', 'todo:read']]]);
  roles.rows = [];
  roles.grants = [];
  stamps.length = 0;
  resets.rows = [];
  outbox.length = 0;
  vi.mocked(userService.create).mockClear();
});

describe('authService rate limiting', () => {
  it('the sixth login attempt is refused after five failures — even with the right password', async () => {
    await seedUser({ id: 21, email: 'throttle@b.co' });
    for (let i = 0; i < 5; i++) {
      expect(await authService.login('throttle@b.co', 'wrong')).toBeNull();
    }
    await expect(authService.login('throttle@b.co', 'correct horse battery')).rejects.toThrowError(
      /too many/i,
    );
  });

  it('a successful login forgives earlier failures', async () => {
    await seedUser({ id: 22, email: 'forgiven@b.co' });
    for (let i = 0; i < 4; i++) {
      expect(await authService.login('forgiven@b.co', 'wrong')).toBeNull();
    }
    expect(await authService.login('forgiven@b.co', 'correct horse battery')).not.toBeNull();
    // The slate is clean: four more failures fit before the limit again.
    for (let i = 0; i < 4; i++) {
      expect(await authService.login('forgiven@b.co', 'wrong')).toBeNull();
    }
  });

  it('forgot is capped per submitted address — ghosts included, no enumeration', async () => {
    for (let i = 0; i < 3; i++) {
      expect(await authService.requestPasswordReset('ghost-throttle@b.co')).toBeNull();
    }
    await expect(authService.requestPasswordReset('ghost-throttle@b.co')).rejects.toThrowError(
      /too many/i,
    );
  });
});

describe('authService password reset', () => {
  it('unknown email resolves null and sends nothing — no enumeration', async () => {
    expect(await authService.requestPasswordReset('ghost@b.co')).toBeNull();
    expect(outbox).toEqual([]);
  });

  it('known email stores only the hash and mails the token', async () => {
    await seedUser();
    const result = await authService.requestPasswordReset('a@b.co');
    expect(result!.token).toMatch(/^[0-9a-f]{64}$/);
    expect(resets.rows[0]!.tokenHash).toBe(sha256(result!.token));
    expect(outbox).toHaveLength(1);
    expect(outbox[0]!.to).toBe('a@b.co');
    expect(outbox[0]!.text).toContain(result!.token);
  });

  it('reset changes the password, revokes every session, and burns the token', async () => {
    await seedUser();
    const { token: sessionToken } = (await authService.login('a@b.co', 'correct horse battery'))!;
    const { token } = (await authService.requestPasswordReset('a@b.co'))!;

    await authService.resetPassword(token, 'a brand new passphrase');
    expect(state.users[0]!.passwordHash).toBe('reset:a brand new passphrase');
    expect(await authService.actorFromToken(sessionToken)).toBeNull();
    await expect(authService.resetPassword(token, 'again')).rejects.toThrowError(/unauthorized/i);
  });

  it('expired and garbage tokens are refused', async () => {
    await seedUser();
    const { token } = (await authService.requestPasswordReset('a@b.co'))!;
    resets.rows[0]!.expiresAt = new Date(Date.now() - 1000);
    await expect(authService.resetPassword(token, 'whatever whatever')).rejects.toThrowError(
      /unauthorized/i,
    );
    await expect(authService.resetPassword('junk', 'whatever whatever')).rejects.toThrowError(
      /unauthorized/i,
    );
  });
});

describe('authService.login', () => {
  it('returns a bearer token; only its sha256 digest is stored', async () => {
    await seedUser();
    const result = await authService.login('a@b.co', 'correct horse battery');
    expect(result).not.toBeNull();
    expect(result!.token).toMatch(/^[0-9a-f]{64}$/);
    expect(state.sessions).toHaveLength(1);
    expect(state.sessions[0]!.tokenHash).toBe(sha256(result!.token));
    expect(state.sessions[0]!.tokenHash).not.toBe(result!.token);
    expect(state.sessions[0]!.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('returns null for a wrong password and for an unknown email — indistinguishably', async () => {
    await seedUser();
    expect(await authService.login('a@b.co', 'wrong')).toBeNull();
    expect(await authService.login('nobody@b.co', 'correct horse battery')).toBeNull();
    expect(state.sessions).toHaveLength(0);
  });

  it('refuses a locked account even with the right password', async () => {
    await seedUser({ isLocked: true });
    expect(await authService.login('a@b.co', 'correct horse battery')).toBeNull();
  });
});

describe('authService.actorFromToken', () => {
  it('resolves a valid token to an Actor whose can() reflects role permissions', async () => {
    await seedUser();
    const { token } = (await authService.login('a@b.co', 'correct horse battery'))!;
    const actor = await authService.actorFromToken(token);
    expect(actor).not.toBeNull();
    expect(actor!.id).toBe(1);
    expect(actor!.can('todo:create')).toBe(true);
    expect(actor!.can('todo:remove')).toBe(false);
  });

  it("the '*' permission grants everything", async () => {
    state.permissions.set(7, ['*']);
    await seedUser();
    const { token } = (await authService.login('a@b.co', 'correct horse battery'))!;
    const actor = await authService.actorFromToken(token);
    expect(actor!.can('anything:at-all')).toBe(true);
  });

  it("merges the user's surface overlay into can() as '<surface>:access' — additive over role grants", async () => {
    await seedUser({ surfaces: ['hub', 'admin'] });
    const { token } = (await authService.login('a@b.co', 'correct horse battery'))!;
    const actor = await authService.actorFromToken(token);
    expect(actor!.can('hub:access')).toBe(true);
    expect(actor!.can('admin:access')).toBe(true);
    expect(actor!.can('todo:create')).toBe(true); // role grants still apply
    expect(actor!.can('public:access')).toBe(false); // never granted, never surfaced
  });

  it('grants no surface access when the overlay is empty', async () => {
    await seedUser({ surfaces: [] });
    const { token } = (await authService.login('a@b.co', 'correct horse battery'))!;
    const actor = await authService.actorFromToken(token);
    expect(actor!.can('hub:access')).toBe(false);
  });

  it('seedAdmin bootstraps the Superuser role + * grant + user, and is idempotent', async () => {
    const first = await authService.seedAdmin('root@example.com', 'a very long passphrase');
    expect(first.created).toBe(true);
    expect(roles.rows).toEqual([{ id: 1, name: 'Superuser' }]);
    expect(roles.grants).toEqual([[1, 1]]);
    expect(state.users[0]!.email).toBe('root@example.com');

    const again = await authService.seedAdmin('root@example.com', 'a very long passphrase');
    expect(again).toEqual({ created: false, user_id: first.user_id });
    expect(state.users).toHaveLength(1);
  });

  // identity-keyed-audit/01: every bootstrap write names a user that exists —
  // the one just created — never a made-up id 1.
  it('seedAdmin: the admin audits itself into existence and stamps every write after it', async () => {
    const { user_id } = await authService.seedAdmin('root@example.com', 'a very long passphrase');
    expect(user_id).not.toBe(1);
    expect(state.users[0]!.auditUser_id).toBe(user_id);
    expect(stamps.length).toBeGreaterThan(0);
    expect(new Set(stamps)).toEqual(new Set([user_id]));
  });

  it('seedSystem: locked, self-stamped, and the role writes stamped by it', async () => {
    const { created, user_id } = await authService.seedSystem();
    expect(created).toBe(true);
    const row = state.users.find((u) => u.id === user_id)!;
    expect(row.isLocked).toBe(true);
    expect(row.auditUser_id).toBe(user_id);
    expect(new Set(stamps)).toEqual(new Set([user_id]));
  });

  it('returns null for garbage, expired, and logged-out tokens', async () => {
    await seedUser();
    const { token } = (await authService.login('a@b.co', 'correct horse battery'))!;
    expect(await authService.actorFromToken('not-a-token')).toBeNull();

    state.sessions[0]!.expiresAt = new Date(Date.now() - 1000);
    expect(await authService.actorFromToken(token)).toBeNull();

    state.sessions[0]!.expiresAt = new Date(Date.now() + 60_000);
    await authService.logout(token);
    expect(await authService.actorFromToken(token)).toBeNull();
  });
});

describe('authService.me', () => {
  it('lists role permissions and surface-overlay access together, sorted, without duplicates', async () => {
    state.permissions.set(7, ['todo:read', 'hub:access']); // role already grants hub:access
    await seedUser({ surfaces: ['hub', 'admin'] });
    const me = await authService.me(1);
    expect(me!.capabilities).toEqual(['admin:access', 'hub:access', 'todo:read']);
    expect(me!.all).toBe(false);
  });

  it("still reports 'all' when the role holds '*', regardless of the surface overlay", async () => {
    state.permissions.set(7, ['*']);
    await seedUser({ surfaces: ['hub'] });
    const me = await authService.me(1);
    expect(me!.all).toBe(true);
  });
});

describe('authService.mintSession', () => {
  it('mints a session stamped by the given actor, with the standard TTL, and returns the bearer token', async () => {
    await seedUser();
    const before = Date.now();
    const result = await authService.mintSession(1, { id: 1, can: () => false });
    expect(result.user_id).toBe(1);
    expect(result.token).toMatch(/^[0-9a-f]{64}$/);
    const row = state.sessions.find((s) => s.tokenHash === sha256(result.token));
    expect(row).toBeDefined();
    expect(row!.auditUser_id).toBe(1);
    const ttl = row!.expiresAt.getTime() - before;
    expect(ttl).toBeGreaterThan(29 * 24 * 3600 * 1000);
    expect(ttl).toBeLessThan(31 * 24 * 3600 * 1000);
  });

  it('is the seam login and SSO redeem both mint through — same shape, one place the TTL lives', async () => {
    await seedUser();
    const loginResult = (await authService.login('a@b.co', 'correct horse battery'))!;
    const directResult = await authService.mintSession(1, { id: 1, can: () => false });
    // Both are real, distinct, validly-shaped sessions minted the same way.
    expect(state.sessions).toHaveLength(2);
    expect(loginResult.token).not.toBe(directResult.token);
  });
});
