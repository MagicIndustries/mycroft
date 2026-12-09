---
name: hodor-upgrade-blocks
description: Pull upstream registry-block changes into the app and resolve any conflicts. Use when updating a block, upgrading the template, or after a registry release.
---

# Upgrade blocks

## Steps

1. Commit or stash local work first — updates rewrite files in place.
   `hodor diff <block>` previews exactly what will happen per file.
2. `hodor update <block>` — machine-owned bases are rewritten wholesale
   (your code lives in the paired extensions), tables are three-way merged
   (a moved table triggers `pnpm db:generate` for the migration), and files
   with both local and upstream edits land as standard `<<<<<<< local`
   markers (exit code 2). A hand-edited base is merged loudly — move those
   customizations to the extension afterwards. Owned extensions you never
   edited fast-forward to the block's new template; edited ones are left
   untouched but any `OWNED DRIFT` line means the template moved under
   your edits — reconcile those by hand (step 3 applies).
3. For each conflict: keep local customizations, take upstream structure,
   delete the markers. A conflicted `*.gen.ts(x)` index isn't merged by
   hand — run `hodor sync`, which rebuilds it. The base snapshot in
   `.hodor/blocks/<block>/` shows what changed upstream.
4. If the update added npm deps, `pnpm install`. If it flagged contract or
   schema bases, review them — the typed client turns breaking API changes
   into compile errors.

## Verification (all must pass)

- [ ] `grep -rn '<<<<<<<' --include='*.ts*' packages` finds nothing
- [ ] `hodor sync --check` — indexes current
- [ ] `pnpm typecheck && pnpm test && pnpm lint && pnpm lint:deps` (lint = biome + hodor check)
- [ ] `pnpm dev` boots and the app's main flows answer
- [ ] `hodor.lock` was updated by the CLI (never by hand)
