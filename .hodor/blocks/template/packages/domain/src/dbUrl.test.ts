import { afterEach, describe, expect, it } from 'vitest';
import { resolveDatabaseUrl } from './dbUrl.js';

const KEYS = [
  'DATABASE_URL',
  'HODOR_DBHOST',
  'HODOR_DBPORT',
  'HODOR_DBNAME',
  'HODOR_DBUSER',
  'HODOR_DBPASS',
  'USER',
] as const;
const saved = new Map(KEYS.map((k) => [k, process.env[k]]));

function env(values: Partial<Record<(typeof KEYS)[number], string>>): void {
  for (const k of KEYS) delete process.env[k];
  for (const [k, v] of Object.entries(values)) process.env[k] = v;
}

afterEach(() => {
  for (const [k, v] of saved) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

describe('resolveDatabaseUrl', () => {
  it('uses DATABASE_URL as-is when it is set', () => {
    // The escape hatch: a managed provider's string with query parameters
    // cannot be expressed by five discrete pieces, and must survive intact.
    env({ DATABASE_URL: 'postgres://u:p@h:6543/db?sslmode=require', HODOR_DBHOST: 'ignored' });
    expect(resolveDatabaseUrl()).toBe('postgres://u:p@h:6543/db?sslmode=require');
  });

  it('ignores an empty DATABASE_URL rather than emitting a broken string', () => {
    // Compose's `${VAR:-}` passthrough delivers unset as '', not undefined.
    env({ DATABASE_URL: '', HODOR_DBNAME: 'app', HODOR_DBUSER: 'someone' });
    expect(resolveDatabaseUrl()).toBe('postgres://someone@localhost:5432/app');
  });

  it('assembles the pieces when DATABASE_URL is absent', () => {
    env({
      HODOR_DBHOST: 'db.internal',
      HODOR_DBPORT: '6543',
      HODOR_DBNAME: 'shop',
      HODOR_DBUSER: 'app',
      HODOR_DBPASS: 'secret',
    });
    expect(resolveDatabaseUrl()).toBe('postgres://app:secret@db.internal:6543/shop');
  });

  it('escapes a password containing URL-significant characters', () => {
    // The failure this prevents: `p@ss/word` hand-composed reads as host
    // `ss` — and the error says the host is unreachable, never that the
    // quoting was wrong.
    env({ HODOR_DBUSER: 'app', HODOR_DBPASS: 'p@ss/word:1', HODOR_DBNAME: 'shop' });
    expect(resolveDatabaseUrl()).toBe('postgres://app:p%40ss%2Fword%3A1@localhost:5432/shop');
  });

  it('omits the colon entirely when there is no password', () => {
    // `user:@host` is not the same as `user@host` to every driver.
    env({ HODOR_DBUSER: 'app', HODOR_DBNAME: 'shop' });
    expect(resolveDatabaseUrl()).toBe('postgres://app@localhost:5432/shop');
  });

  it('falls back to the OS user, not to postgres', () => {
    // A Homebrew install creates a role named after the OS user and no
    // `postgres` role, so guessing `postgres` fails on a fresh checkout.
    env({ USER: 'devperson' });
    expect(resolveDatabaseUrl()).toBe('postgres://devperson@localhost:5432/app');
  });

  it('still has postgres to fall back on where there is no OS user', () => {
    env({});
    expect(resolveDatabaseUrl()).toBe('postgres://postgres@localhost:5432/app');
  });
});
