import { createHash } from 'node:crypto';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Cross-surface SSO handoff: mint + redeem on in-memory repository doubles
// (same style as auth.service.test.ts). The authCode table is the codes'
// own storage — reset tokens and SSO codes can never cross protocols.

const state = {
  users: [] as Array<{
    id: number;
    email: string;
    passwordHash: string;
    role_id: number;
    isLocked: boolean;
  }>,
  sessions: [] as Array<{
    user_id: number;
    tokenHash: string;
    expiresAt: Date;
    auditUser_id: number;
  }>,
};
const codes: {
  rows: Array<{
    id: number;
    user_id: number;
    codeHash: string;
    expiresAt: Date;
    usedAt: Date | null;
  }>;
} = { rows: [] };
const resets: {
  rows: Array<{
    id: number;
    user_id: number;
    tokenHash: string;
    expiresAt: Date;
    usedAt: Date | null;
  }>;
} = { rows: [] };

vi.mock('../user/user.repository.js', () => ({
  userRepository: {
    findOne: vi.fn(async (where: { email?: string }) =>
      state.users.find((u) => where.email === undefined || u.email === where.email),
    ),
    findById: vi.fn(async (id: number) => state.users.find((u) => u.id === id)),
  },
}));
vi.mock('./session.repository.js', () => ({
  sessionRepository: {
    create: vi.fn(
      async (
        data: { user_id: number; tokenHash: string; expiresAt: Date },
        actor: { id: number },
      ) => {
        const row = { ...data, auditUser_id: actor.id };
        state.sessions.push(row);
        return row;
      },
    ),
  },
}));
vi.mock('./auth-code.repository.js', () => ({
  authCodeRepository: {
    create: vi.fn(async (user_id: number, codeHash: string, expiresAt: Date) => {
      codes.rows.push({ id: codes.rows.length + 1, user_id, codeHash, expiresAt, usedAt: null });
    }),
    findValidByCodeHash: vi.fn(async (codeHash: string, now: Date) =>
      codes.rows.find((r) => r.codeHash === codeHash && r.expiresAt > now && r.usedAt === null),
    ),
    markUsed: vi.fn(async (id: number) => {
      const row = codes.rows.find((r) => r.id === id);
      if (row) row.usedAt = new Date();
    }),
  },
}));
vi.mock('./password-reset.repository.js', () => ({
  passwordResetRepository: {
    create: vi.fn(async (user_id: number, tokenHash: string, expiresAt: Date) => {
      resets.rows.push({ id: resets.rows.length + 1, user_id, tokenHash, expiresAt, usedAt: null });
    }),
    findValidByTokenHash: vi.fn(async (tokenHash: string, now: Date) =>
      resets.rows.find((r) => r.tokenHash === tokenHash && r.expiresAt > now && r.usedAt === null),
    ),
    markUsed: vi.fn(async () => {}),
  },
}));
vi.mock('../role/role.repository.js', () => ({
  roleRepository: { permissionNamesFor: vi.fn(async () => []) },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn(async () => {}) } }));
vi.mock('#providers', () => ({ mail: { send: vi.fn(async () => ({ id: 'test' })) } }));
vi.mock('../user/user.service.js', () => ({ userService: {} }));

import { authService } from './auth.service.js';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const staff = { id: 7, can: () => false };

beforeEach(() => {
  state.users = [
    { id: 7, email: 'staff@example.com', passwordHash: 'x', role_id: 3, isLocked: false },
  ];
  state.sessions = [];
  codes.rows = [];
  resets.rows = [];
});

describe('cross-surface SSO handoff', () => {
  it('mints a one-time code storing only its hash, in its own table', async () => {
    const { code } = await authService.createSsoCode(staff);
    expect(code).toMatch(/^[0-9a-f]{64}$/);
    expect(codes.rows).toHaveLength(1);
    expect(codes.rows[0]!.user_id).toBe(7);
    expect(codes.rows[0]!.codeHash).toBe(sha256(code));
    expect(resets.rows).toHaveLength(0);
  });

  it('redeems into a fresh session and burns the code (single use)', async () => {
    const { code } = await authService.createSsoCode(staff);
    const result = await authService.redeemSsoCode(code);
    expect(result).not.toBeNull();
    expect(result!.user_id).toBe(7);
    expect(state.sessions).toHaveLength(1);
    expect(state.sessions[0]!.tokenHash).toBe(sha256(result!.token));

    expect(await authService.redeemSsoCode(code)).toBeNull();
    expect(state.sessions).toHaveLength(1);
  });

  it('rejects expired and unknown codes', async () => {
    const { code } = await authService.createSsoCode(staff);
    codes.rows[0]!.expiresAt = new Date(Date.now() - 1);
    expect(await authService.redeemSsoCode(code)).toBeNull();
    expect(await authService.redeemSsoCode('deadbeef'.repeat(8))).toBeNull();
    expect(state.sessions).toHaveLength(0);
  });

  it('rejects a code whose user has since been locked — and still burns it', async () => {
    const { code } = await authService.createSsoCode(staff);
    state.users[0]!.isLocked = true;
    expect(await authService.redeemSsoCode(code)).toBeNull();
    expect(codes.rows[0]!.usedAt).not.toBeNull();
  });

  it('never crosses protocols with password reset (separate tables)', async () => {
    // A real reset token never redeems as an SSO code.
    const reset = await authService.requestPasswordReset('staff@example.com');
    expect(await authService.redeemSsoCode(reset!.token)).toBeNull();
    // And minting an SSO code writes nothing a reset lookup could find.
    const { code } = await authService.createSsoCode(staff);
    expect(
      resets.rows.find(
        (r) => r.tokenHash === sha256(code) || r.tokenHash === sha256(`sso:${code}`),
      ),
    ).toBeUndefined();
    expect(state.sessions).toHaveLength(0);
  });
});
