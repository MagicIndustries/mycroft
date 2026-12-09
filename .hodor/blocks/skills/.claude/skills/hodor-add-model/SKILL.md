---
name: hodor-add-model
description: Generate a full model stack (table → repository → service → controller → router → client module) — everything wires itself. Use whenever a new domain model/entity/resource is added to the app.
---

# Add a model

## Steps

1. `hodor add model <Name> [field:type ...] [--api <name>] [--audit full|timestamps|none] [--public <api>] [--soft-delete]` —
   PascalCase name; inline field specs are canonical
   (`title:string amount:decimal customer:ref(Customer)`; types: string,
   string(n), text, int, decimal, boolean, timestamp, ref(Model),
   enum(a,b,c), json, image, images).
   **A trailing `?` makes the column nullable** — `publishedAt:timestamp?`,
   `customer:ref(Customer)?`, `title:string(120)?`. Without it the column is
   `NOT NULL` and the base-schema line is required, which is wrong for every
   provenance-style column (last seen, verified at, withdrawn at) and makes
   an admin form the user cannot submit honestly. Decide nullability when you
   generate the model, not by editing three files afterwards.
   **`enum(a,b,c)` is where a closed vocabulary goes** —
   `status:enum(draft,review,published)`. It writes an owned
   `<model>.constants.ts` in shared (an `as const` array plus its union type,
   **no zod**), narrows the column to `varchar(...).$type<PostStatus>()`, and
   emits `z.enum(POST_STATUS)` in the base schema; the admin form renders a
   select with no further work (a *nullable* field of any kind still renders
   as a text box for now — see the ui block's
   `.scratch/ui-nullable-fields/issues/01`). The vocabulary module has to exist because
   the layer law forbids a table importing schemas — it is the leaf both
   sides depend on. Add a value by editing that file; nothing else changes.

   `--api` picks the
   surface for the admin router (single-surface apps skip it; multi-surface
   apps prompt). `--public <api>` also emits the public surface (empty
   `<model>.public.contract.ts` + `<model>.public.router.ts` — step 5).
   `--audit` declares a reduced audit level with the lint marker.
   `--audited` (audit-log block ≥ 0.6.0 required) emits the typed
   audit-event vocabulary (`<model>.audit-events.ts` — owned; extend it
   for bespoke consequential actions) and weaves `auditLogService.record`
   calls into every service mutation; regen keeps them whenever the
   vocabulary file exists.
   The client module (api slice, routes, thin screens) is emitted
   automatically whenever the app has a client package; `--client <pkg>`
   targets a different client package instead (any `packages/*` SPA with an
   `index.html`, e.g. a second SPA) — its `ui` block copy installs via
   `hodor add ui --client <pkg>`, and a starter `src/tsr.ts` is scaffolded
   on first contact. The generator
   refuses to overwrite (a name collision means the model exists — stop and
   ask). **No manual registration anywhere**: the router, the client
   contract, and the client routes are wired by `hodor sync` (which the
   command runs, and `hodor dev` keeps running).
2. On a `--soft-delete` model, every custom query you add to the owned
   repository extension MUST compose the exported `<model>NotDeleted`
   predicate (`where(and(<model>NotDeleted, ...))`) unless it is explicitly
   a `...WithDeleted` method — soft-deleted rows are invisible by default
   everywhere except the admin list (which passes `withDeleted: true` and
   grays them).
3. Customize the owned files: extra columns and constraints in
   `<model>.table.ts` (mirror shape changes in the **extension**
   `<model>.schemas.ts` via `SchemaBase.extend({...})`); domain
   rules in the `<model>.service.ts` extension (add methods, or redefine
   `create`/`update` after the spread). Never edit a `.base.ts` — that's
   `hodor update`'s file. Keep secrets out of the entity schema (see
   identity's user stack). Date columns are app-stamped (`$defaultFn`),
   never SQL `DEFAULT (now())`.
4. Permission checks live in the **router** (`actor.can('<model>:read')`
   etc. — generated with the standard grammar); the controller stays
   check-free orchestration.
5. With `--public <api>`: add routes to `<model>PublicContract` using
   `<Model>PublicSchema` (the allowlist) for every response — never
   `<Model>Schema` — and implement them in `<model>.public.router.ts`
   calling the domain controller. The public package is lint-fenced to
   `*.public.contract` imports; it can co-locate with admin or deploy alone
   (`HODOR_APIS=<api>`).
6. Fill the client screen markers (`-- columns` / `-- row fields`) in
   `modules/<model>/<Name>List.tsx`; SchemaForm builds the form from the
   create schema automatically. The screens are owned — diverge freely; the
   composites underneath keep updating.
7. Create the table: `pnpm db:push` (dev) or
   `pnpm db:generate && pnpm db:migrate` (tracked migration in the
   protected `migrations/` path).
8. Register the contract(s) in `packages/server/scripts/generate-openapi.ts`
   and refresh: `pnpm openapi`.

## Verification (all must pass)

- [ ] `pnpm typecheck` — routers are compile-checked against contracts
- [ ] `pnpm test` — the generated service test passes
- [ ] `pnpm lint && pnpm lint:deps` — biome + hodor check (framework laws) + dependency graph clean
- [ ] `hodor sync --check` — indexes current
- [ ] `pnpm dev` + list the model through the app's own client path — a list envelope, no undeclared fields
