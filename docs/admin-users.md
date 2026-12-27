# Admin users

Scripts for bootstrapping and recovering login access, shipped by the
`identity` block. Both need `DATABASE_URL` set (or in `.env`) and the
`user`/`role`/`permission` tables already migrated (`pnpm db:push` or
`pnpm db:generate && pnpm db:migrate`).

**Neither takes the password as an argument.** An argument lands in shell
history and in any process listing, so each script gets it, in order, from:

1. `ADMIN_PASSWORD`, for CI and scripted setups;
2. stdin, when something is piped in;
3. a masked prompt on a terminal, typed twice.

(An argument still works, with a warning, so an old command in someone's notes
doesn't break.)

## First admin (`seed-admin`)

```
pnpm exec tsx --env-file-if-exists=.env packages/domain/scripts/seed-admin.ts <email>
```

Idempotent: it creates a `Superuser` with permission `*` if `<email>` doesn't
exist yet; otherwise it reports the existing user and changes nothing.
`hodor init` and `hodor add identity` print this command with a real email and
a generated password. The password is shown once, in the terminal, and isn't
stored anywhere (not `.env`, not a report file), so save it, then paste it at
the prompt.

## Reset a password

```
hodor auth reset-password <email>
```

For an account that already exists: it rotates the password hash. It prompts
for the new password (masked, twice), or takes it from `--password-stdin` or
`ADMIN_PASSWORD`, and hands it to the app's own
`packages/domain/scripts/reset-admin-password.ts` over stdin. The CLI never
touches the database or the hashing itself: the script runs the app's
`userService.setPassword` against the app's own database settings. It fails,
saying so, if `<email>` isn't found; it never creates a user.

The script also runs on its own, and then checks the email before it asks for
the password:

```
pnpm exec tsx --env-file-if-exists=.env packages/domain/scripts/reset-admin-password.ts <email>
```

Admin users are created by the seed script and never by sign-up.
