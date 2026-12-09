# The Hodor Constitution

Consumed at plan time by agents and humans alike. If code and constitution
disagree, one of them is wrong — fix whichever it is, never ignore the drift.

## The five aims

1. **Fast best-practice monorepo scaffolding** — `hodor init` copies a canonical template; generators emit per-model stacks in seconds.
2. **Layered code separation without boilerplate grunt work** — generated plain code enforced by lint, not runtime magic: *generators propose, plain code holds, lint/CI dispose, skills teach.*
3. **Swappable external services** — the Provider seam is the one published runtime library.
4. **Write once, use everywhere** — versioned copy-in blocks with a real update channel; pairs keep customizations through updates.
5. **One server, many APIs, mergeable or splittable** — developer-named surfaces, config-selected mounting, the collision abort, and the PubSub/Jobs wires for real splits.

**The governing rule for every mechanism: publish what must upgrade centrally, copy what apps will customize.** (`@hodor/core` is published; everything in this repo arrived by copy and is yours.)

## The ten binding requirements

1. **TypeScript-first.**
2. **Generated plain code + lint; no runtime scaffolding.** A missing layer is a lint error, never a runtime fallback.
3. **Layer law**: Model → Repository → Service → Controller → Router; repository-only writes with a mandatory acting user; universal audit triplet (`createdAt`, `updatedAt` on-update, `auditUser_id`) unless the table declares a reduced level (`// hodor-audit: timestamps|none`); one-direction imports.
4. **Service→Service calls allowed, acyclic**; every other cross-stack shortcut is forbidden by lint; use events for decoupled reactions, jobs for durable work.
5. **Provider seam kept thin, wrapping proven libraries**; per-call override via typed accessor; adapters chosen in the composition root, never at call sites.
6. **Drizzle**; PostgreSQL is the default dialect, MySQL supported (ADR-0001) — one dialect per project, the config's `providers.database.driver` is authoritative.
7. **Fastify + ts-rest + Zod**; contracts are the API spec.
8. **Validation at the contract edge — both directions.** Requests parse against shared Zod schemas before handlers run; responses are stripped to the contract — `defineRouter` turns response validation on unconditionally (without it, raw rows — password hashes included — go over the wire).
9. **pnpm workspaces + Biome** (format + style lint) with the framework laws in **`hodor check`** (layer law, substitution law, audit markers, public-surface fence, wired-in-index); dependency-cruiser in CI for cycles; `hodor sync --check` is the staleness rung.
10. **Multi-API merge/split is a hard requirement** carried by the composition module: `HODOR_APIS`/`HODOR_CONSUMERS` subsets, boot-time route-collision abort, bus transport + jobs backend for cross-process.

## Pairs and the substitution law

Every generated or block-shipped behavior file is a **pair**: a machine-owned
`.base.ts` (rewritten wholesale by `regen`/`update` — never edit) and an
owned extension re-exporting the canonical name (your code goes here; add
methods or redefine base ones after the spread). **Only the paired extension
may import a `.base` module** (lint) — every other import site uses the
extension's canonical export, so extension overrides win everywhere. Tables
are owned outright.

## The layer law as an import matrix

| from \ may import | constants | schemas | contract | table | repository | service | controller |
|---|---|---|---|---|---|---|---|
| **constants** | — | — | — | — | — | — | — |
| **contract** | ✓ | ✓ | — | — | — | — | — |
| **table** | ✓ | — | — | — | — | — | — |
| **repository** | ✓ | ✓ | — | ✓ | — | — | — |
| **service** | ✓ | ✓ | — | — | ✓ | ✓ (acyclic) | — |
| **controller** | ✓ | ✓ | — | — | — | ✓ | — |
| **router** | ✓ | ✓ | ✓ | — | — | — | ✓ |
| **consumer** | ✓ | ✓ | — | — | — | ✓ | ✓ |

**A table imports no other layer — not even its own schemas.** `regen`
derives the schema layer *from* the table (the base schema file says so in
its own comment), so a table importing schemas would make the derived thing
an input to its own source. The one import a table legitimately wants is a
*type*, to narrow a `varchar` with `.$type<...>()` — and that is what the
constants column is for.

A **`<model>.constants.ts`** in `packages/shared/src/<model>/` is a closed
vocabulary: `as const` arrays and the union types derived from them, **no
zod, no schema imports**. It is a leaf — every layer may read one, it reads
nothing back — so the domain table and the schema layer can share one
definition of a vocabulary without depending on each other. `hodor add model
Post status:enum(draft,published)` writes it, the column, and the
`z.enum(POST_STATUS)` line together; the file is owned from birth, so adding
a value to it is the whole job. Capabilities declarations are leaves for the
same reason.

Controllers live in **domain** (`packages/domain/src/<model>/`) — they are
the orchestration tier every entry point calls: routers, consumers, jobs,
CLIs. (`*.job.ts` files are deliberately unregulated: background work may
need direct repository access — the media variants job does.) Enforced by `hodor check` (the agent's on-edit hook and CI run it;
`pnpm lint` chains it after Biome) and dependency-cruiser in CI (cycles,
package escapes, unresolvable imports). Cross-package imports use workspace
names (`@app/*`) — relative paths never leave their package.

## The file grammar

```
packages/shared/src/<model>/   <model>.constants.ts               (owned; enum vocab)
                               <model>.schemas.base.ts + .schemas.ts
                               <model>.contract.base.ts + .contract.ts
                               <model>.public.contract.ts        (opt-in anonymous surface)
packages/domain/src/<model>/   <model>.table.ts                  (owned)
                               <model>.repository.base.ts + .repository.ts
                               <model>.service.base.ts + .service.ts (+ .service.test.ts)
                               <model>.controller.base.ts + .controller.ts
packages/domain/src/**/        *.consumer.ts  *.subscriber.ts  *.job.ts
packages/apis/<api>/src/routers/  <model>.router.ts  <model>.public.router.ts
packages/client/src/modules/<model>/  <model>.api.ts  <model>.routes.tsx  screens
*.gen.ts(x)                    machine-owned wiring indexes — hodor sync only
```

CRUD is the lean 12: `findById findOne findMany count exists / create
createMany update updateMany remove removeMany` (`--soft-delete` extends to
the lean 15: soft `remove`/`removeMany` + `restore removeHard withDeleted`).
**Soft-delete visibility rule**: on a soft model, EVERY read excludes
`deletedAt IS NOT NULL` rows unless it opts in explicitly (`withDeleted`,
or a `…WithDeleted` method name). The generated base enforces this and
exports the predicate (`<model>NotDeleted`) — custom queries in the owned
repository extension MUST compose it (public surfaces especially: a leaked
soft-deleted row is the bug class this rule exists for). The one sanctioned
opt-in surface is the ADMIN list screen, which passes `withDeleted: true`
by default and grays deleted rows; its switch hides them.
Writes take an `Actor` and are runtime-asserted (`assertActor`); the audit
columns are stamped in the repository and nowhere else; non-request writes
act as the seeded System user (`createSystemActor`). Plain modules — no
classes, no inheritance, no `this`.

## Wiring

Registration is file existence, never an edit: `hodor sync` (and the
`hodor dev` watcher) rebuilds `routers.gen.ts`, `consumers.gen.ts`,
`jobs.gen.ts`, `capabilities.gen.ts`, `tsr.gen.ts`, and `routes.gen.tsx`.
A wiring file missing from its index is a lint error; the fix is
`hodor sync`.

## Ownership and change

- Generated and installed code is **owned by the app** from the moment it
  lands — except machine-owned files (`.base.ts` halves, `*.gen.ts(x)`),
  which their headers mark.
- `hodor regen model <Name>` rewrites drifted **bases** in place; drifted
  **owned** files get a pristine `.regen.*` sibling to reconcile and delete.
- `hodor update <block>` rewrites bases wholesale, three-way-merges tables
  (a moved table triggers the migration generation), and loudly merges a
  hand-edited base. Owned extensions you never edited fast-forward to the
  new template; edited ones are left alone but report `OWNED DRIFT` when
  the template moved — reconcile by hand. `hodor diff` previews all of it.
- **Protected paths** — never hand-edit: `hodor.lock`, `.hodor/` (base
  snapshots), `migrations/`, `*.gen.ts(x)`, deployed `*.table.ts`.

## Forms

**Every form is a `HodorForm` (or `SchemaForm`, its schema-driven wrapper);
every input inside it is a hodor Field; anything a field needs from the
server is a form recipe you generate** (`hodor add form-recipe
<checks|attachments> --model X`). Never hand-roll a `<form>` or bind raw
`<input>`s: the engine owns validation timing (validate on change, display
after blur/submit), per-field server-error mapping, dirty state, and
debounced live checks — hand-rolled forms silently lose all of it. Fields
consume only the L2 `--field-*` theme tokens, which derive from the L1
semantic tokens (`index.css`); retheme at L1, override L2 only where forms
should diverge, and never introduce a token without adding it to
`theme.test.ts`. Docs: `forms.md`, `recipes.md`, `theming.md` in the
framework repo.

## Authorization

**Routers gate**: permission checks (`actor.can('<resource>:<action>')`; the
`'*'` permission grants all) live at the surface — per-API rules travel with
the surface they protect. Capabilities are declared next to the code that
needs them (`<name>.capabilities.ts` via `defineCapabilities`) and gathered
by sync into `capabilities.gen.ts`. Controllers and services hold no permission
checks; repositories never check permissions — they require an Actor for
audit stamping, and the router has already decided. Public surfaces are
anonymous by declaration (`surface: 'public'` + the `*.public.contract`
lint fence), never by forgetting a check.

## Enforcement rungs

Forgetting the command is not a loophole. The laws run at four moments:

1. **On save** — `hodor dev` re-checks after every source change (printed,
   non-fatal), and the agent hook (`.claude/settings.json`) runs
   `hodor check` after every agent edit (blocking feedback).
2. **On commit** — `.githooks/pre-commit` (wired by `hodor init`) runs
   `hodor check` + `hodor sync --check`; `--no-verify` is the deliberate
   escape hatch, not a default.
3. **On merge** — `.github/workflows/checks.yml` runs the full gate
   (typecheck, tests, biome, hodor check, sync --check, lint:deps).
4. **At runtime** — `assertActor`, always-on response validation, and the
   route-collision abort backstop the data rules regardless.
