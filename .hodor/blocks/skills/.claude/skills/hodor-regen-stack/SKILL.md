---
name: hodor-regen-stack
description: Re-render a model's generated stack after template evolution and reconcile drift. Use after upgrading @hodor/core or the CLI, or when a stack has fallen behind the current generator output.
---

# Regen a stack

## Steps

1. `hodor regen model <Name> [--api <name>] [--soft-delete]` — use the same
   flags the model was generated with. Owned files are never touched:
   identical files are skipped, missing files are rewritten, drifted files
   get a pristine `<file>.regen.ts` sibling.
2. For each `.regen.ts` sibling: diff it against the owned file, port the
   template improvements into the owned file (everything above the
   `---- custom` marker is generated territory; below it is the app's), and
   **delete the sibling**. Siblings are reconciliation artifacts, never code.
3. If regen rewrote a missing file the app deleted deliberately, delete it
   again and note why in the commit message.
4. Regen re-derives the model's fields from its **table**, including
   nullability (no `.notNull()`) and enum columns (`.$type<PostStatus>()`
   resolved against the model's own `<model>.constants.ts`). It never
   rewrites that vocabulary module — it is owned. If an enum column regens
   as a plain `z.string()`, the narrowing and the vocabulary have got out of
   step: check that `<model>.constants.ts` declares the type as
   `export type X = (typeof X_ARRAY)[number]`.

## Verification (all must pass)

- [ ] `find . -name '*.regen.ts' -not -path '*/node_modules/*'` finds nothing
- [ ] `pnpm typecheck && pnpm test && pnpm lint && pnpm lint:deps` (lint = biome + hodor check)
- [ ] re-running `hodor regen model <Name>` reports everything identical
