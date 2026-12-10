import { describe, expect, it } from 'vitest';
import bcrypt from 'bcrypt';
import argon2 from 'argon2';
import { hashPassword, verifyPassword } from './passwords.js';

describe('passwords (ADR: Rails-compatible bcrypt)', () => {
  it('hashes to a bcrypt digest with the salt embedded, and round-trips', async () => {
    const digest = await hashPassword('correct horse battery');
    expect(digest).toMatch(/^\$2[aby]\$12\$/);
    expect(await verifyPassword(digest, 'correct horse battery')).toBe(true);
    expect(await verifyPassword(digest, 'wrong')).toBe(false);
  });

  it('verifies a Rails-style $2a$ digest byte-for-byte (imported users)', async () => {
    // Rails has_secure_password writes $2a$ — mint one the way Rails would.
    const railsDigest = await bcrypt.hash('imported secret', bcrypt.genSaltSync(12, 'a'));
    expect(railsDigest).toMatch(/^\$2a\$/);
    expect(await verifyPassword(railsDigest, 'imported secret')).toBe(true);
  });

  it('still verifies legacy argon2 digests (pre-switch apps)', async () => {
    const legacy = await argon2.hash('old password', { type: argon2.argon2id });
    expect(await verifyPassword(legacy, 'old password')).toBe(true);
    expect(await verifyPassword(legacy, 'nope')).toBe(false);
  });

  it('rejects unrecognized digest formats instead of throwing', async () => {
    expect(await verifyPassword('deadbeef:1234', 'anything')).toBe(false);
  });
});
