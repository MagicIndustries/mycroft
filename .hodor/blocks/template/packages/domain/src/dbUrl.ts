// Where the database connection string comes from.
//
// Owned — change the defaults to suit this app.
//
// ## Pieces, not a string
//
// Deploy environments set pieces. Moving to a managed instance means a new
// host; rotating a credential means a new password; a read replica means a
// new port. With one composed `DATABASE_URL` every one of those means
// recomposing the whole string by hand, correctly escaped, in whatever
// secret store that environment uses — and getting it wrong looks like a
// wrong host or a missing database, never like a quoting bug.
//
// It also puts escaping where it belongs. A password containing `@`, `/` or
// `:` silently corrupts a hand-composed URL; `encodeURIComponent` here means
// nobody has to remember that.
//
// ## DATABASE_URL still wins
//
// When it is set, it is used as-is and nothing here runs. That keeps every
// existing `.env`, CI job and compose file working, and leaves the escape
// hatch open for connection strings these five pieces cannot express — a
// managed provider's URL with query parameters, say, or `sslmode=require`.
//
// ## Why the user does not default to `postgres`
//
// Because that default is a trap on the machines people actually develop on.
// A Homebrew or Postgres.app install creates a role named after the OS user
// and no `postgres` role at all, so a bare `postgres` default fails with
// `FATAL: role "postgres" does not exist` on a fresh checkout. In Docker and
// in deploy the variable is always set explicitly, so the default never
// applies there — which makes the OS user the right guess in the only case
// where a guess is made.
import { env } from '@hodor/core';

export function resolveDatabaseUrl(): string {
  const explicit = process.env['DATABASE_URL'];
  if (explicit !== undefined && explicit !== '') return explicit;

  // Read through core's env helper: `??` treats only undefined as absent, and
  // a deploy's `${VAR:-}` passthrough delivers an EMPTY STRING for a variable
  // nobody set. With `??` that empty string wins over the default, and you get
  // a connection to host `''` rather than to localhost.
  const host = env.str('HODOR_DBHOST', 'localhost');
  const port = env.str('HODOR_DBPORT', '5432');
  const name = env.str('HODOR_DBNAME', 'app');
  const user = env.optional('HODOR_DBUSER') ?? env.optional('USER') ?? 'postgres';
  const pass = env.str('HODOR_DBPASS', '');

  const auth = pass
    ? `${encodeURIComponent(user)}:${encodeURIComponent(pass)}`
    : encodeURIComponent(user);
  return `postgres://${auth}@${host}:${port}/${name}`;
}
