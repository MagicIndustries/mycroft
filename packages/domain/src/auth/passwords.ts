import bcrypt from 'bcrypt';
import argon2 from 'argon2';

/**
 * Password hashing (ADR: Rails-compatible bcrypt): new digests are bcrypt
 * with the salt embedded in the digest string (`$2b$…`), byte-compatible
 * with Rails `has_secure_password` — external user imports lift digests
 * verbatim. Verification also accepts argon2 digests so apps installed
 * before the switch keep authenticating; their digests migrate naturally
 * whenever the password is next set.
 */

const BCRYPT_COST = 12;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_COST);
}

export async function verifyPassword(digest: string, plain: string): Promise<boolean> {
  if (digest.startsWith('$2')) return bcrypt.compare(plain, digest);
  if (digest.startsWith('$argon2')) return argon2.verify(digest, plain);
  return false;
}
