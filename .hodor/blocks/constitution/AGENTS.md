# This is a Hodor app

Hodor is this project's framework and architecture. Treat it as binding.

**Read `CONSTITUTION.md` before planning any change.** It states the ten
binding requirements — the layer law, pairs and the substitution law,
repository-only writes with an acting user, contracts as the API spec,
validation in both directions. If the code and the constitution disagree, one
of them is wrong: say which, fix that, and never work around the difference.

## Use the skills

Your agent skills directory (`.claude/skills/`) carries the recurring work. If a skill covers what you are
about to do, follow it rather than improvising the same thing differently:

| skill | for |
|---|---|
| `hodor-add-model` | a new domain model — table through client screens, self-wiring |
| `hodor-add-background-work` | a job, consumer or subscriber — pick the shape first |
| `hodor-build-pipeline` | long-running staged work: import, ingest, backfill |
| `hodor-build-form` | anything that submits |
| `hodor-add-auth` | identity, roles, capabilities |
| `hodor-upgrade-blocks` / `hodor-regen-stack` | taking framework changes |

If a skill is wrong, say so and why — that is a ticket, not a licence to
freelance. Deeper reasoning lives in the hodor repo's `docs/` (`guide.md`,
`pipelines.md`, `capabilities.md`, `agents/building-in-an-app.md`); ask for a
path rather than guessing at a rule you cannot read.

## Ownership — the three states

| | |
|---|---|
| `*.base.ts` | **machine-owned.** `hodor update`/`regen` rewrite it wholesale. Never edit; customise in the paired extension. |
| `*.gen.ts` / `*.gen.tsx` | **machine-owned indexes.** `hodor sync` writes them. Never edit — if one looks wrong, its input is wrong. |
| everything else generated | **yours from the moment it lands.** Edit freely. |

**Never hand-wire.** Routers, consumers, jobs, subscribers and capability
declarations are mounted by `hodor sync` (which `hodor dev` keeps running). A
missing wire is a sync you did not run, not a registration you forgot.

## Commands

```
pnpm dev            # boot the server (loads .env if present)
pnpm typecheck      # tsc, whole workspace
pnpm test           # vitest (excludes .hodor snapshots)
pnpm lint           # biome (style) + hodor check (the framework laws)
pnpm lint:deps      # dependency-cruiser: cycles, package escapes, dead imports
hodor add model <Name> [field:type ...] [--grant <role>]   # a full stack, self-wiring
hodor add <block> / hodor update <block> / hodor diff [block]
hodor sync [--check]      # rebuild the machine-owned wiring indexes
hodor regen model <Name>  # bases rewritten; owned files get .regen siblings
```

All five gates — typecheck, test, lint, lint:deps, boot — pass before a change
is done. A red gate you did not cause is still red: report it, do not route
around it.

## Rules that bite

- **Writes go through repositories only, and every write takes an `Actor`.**
  Non-request writes stamp the System user (`createSystemActor`). A row nobody
  can attribute is a row nobody can explain later.
- **Never invent a threshold, batch size or retention window.** Measure it, or
  say plainly that the number is a placeholder and what would replace it.
- **Forms are never hand-rolled** — `SchemaForm`, or `useHodorForm` plus the
  field kit. Every `*FieldBase` is also a plain control taking `value`/
  `onChange`, so the kit works outside a form too; `hideLabel` keeps a toolbar
  control's accessible name.
- **A model's capabilities are granted to nobody** until someone says
  otherwise, so a fresh model's screens are 403 for every role but a
  superuser. `--grant <role>` at generation, or edit `capabilityGrants.ts`.
- **Cross-package imports use `@app/*`**, never `../..`.
- **Never hand-edit** `hodor.lock`, `.hodor/`, or `migrations/`.

## Three habits, each of which cost a real incident

- **Open it in a browser.** Typecheck, tests, lint and `hodor check` have all
  passed against an app that rendered a blank page — a bundling failure is
  invisible to every static check.
- **Query the table; do not read the log.** Work that logged every stage with
  a run id has recorded nothing at all: sink registration is per process.
- **Verify by using the thing**, not by re-reading your own diff.

## Tickets

Issues live at `.scratch/<effort>/issues/NN-slug.md` with a `Status:` line
(`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`,
`wontfix`, `resolved`). Close what you finish in the same change that finishes
it. Found something outside your scope? File it — say what you saw, what it
cost, and what you would do.
