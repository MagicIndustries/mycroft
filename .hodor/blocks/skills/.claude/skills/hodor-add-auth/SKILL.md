---
name: hodor-add-auth
description: Install the identity block and wire login + Actor resolution into the server. Use when the app needs users, login, sessions, or permissions.
---

# Add auth

## Steps

1. `hodor add identity` — router sets map onto your surfaces by tag
   (`auth` → a public API, `admin-crud` → an admin API; override per set
   with `--map auth=<api> --map admin-crud=<api>`; a single-API app
   collapses both onto it — the `can()` guards still protect privileged
   routes). Then `pnpm install` (pulls argon2). Routers wire themselves via
   `hodor sync` — no registration edits.
2. Pass the Actor resolver in `packages/server/src/main.ts` (the one manual
   edit):
   ```ts
   import { resolveActor } from '@app/domain/auth/auth.actor.js';
   const server = await createServer(config, { apis, consumers, resolveActor });
   ```
3. Client: the block ships `modules/auth` (Login/Forgot/Reset + routes) and
   `modules/user` (Users + routes) — sync registers their contracts and
   routes automatically. Nest `<tsr.ReactQueryProvider>` inside
   `QueryClientProvider` in `main.tsx` if the template hasn't already, and
   guard the admin zone in `App.tsx` (the ui block README's guard-zone
   pattern).
4. Create the tables and seed:
   ```
   pnpm db:push
   pnpm exec tsx --env-file-if-exists=.env packages/domain/scripts/seed-admin.ts <email> <password>
   pnpm exec tsx --env-file-if-exists=.env packages/domain/scripts/seed-system.ts
   ```
   The System user is the actor for non-request writes (consumers, jobs,
   anonymous ingestion) — `createSystemActor(id)` with its row id.

## Verification (all must pass)

- [ ] `pnpm typecheck && pnpm test && pnpm lint && pnpm lint:deps` (lint = biome + hodor check)
- [ ] wrong password AND unknown email both → the same 401
- [ ] login with seeded credentials via the public surface → 200 `{ token, userId }`
- [ ] write without token → 401/403; with token → 201 and `auditUser_id` stamped
- [ ] no `passwordHash` anywhere in any response body
- [ ] logout → 204, and the token is refused afterwards
- [ ] `pnpm --filter @app/client build` succeeds and the bundle contains no fastify
