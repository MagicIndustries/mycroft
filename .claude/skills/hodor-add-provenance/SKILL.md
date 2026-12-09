---
name: hodor-add-provenance
description: Decide whether a model's values need provenance (who said so, on what basis, from what) and add it — `--asserted` for competing field values, `--mirrored` for records ingested from an outside source. Use when adding or reviewing any model whose values come from a feed, a rule, an agent's suggestion, or anything a person may later need to prove or overrule.
---

# Add provenance

The failure this prevents is not misuse but **non-use**: nobody adds
provenance until the day they have to prove where a value came from, and by
then there is nothing to backfill from. Decide it when the model is created.

## When to reach for it

Add `--asserted` when **any** of these is true of a field:

- a machine writes it — a rule, an import, an agent's suggestion — and a
  person may overrule it;
- more than one party can have an opinion on it (two suppliers, a rule and a
  person) and the disagreement is worth keeping;
- someone will ask "why does it say that?" and "because the row says so" is
  not an answer.

Add `--mirrored` (which implies `--asserted`) when the **records themselves**
come from outside — a supplier catalogue, a partner feed, a scheduled sync —
and you need to know what upstream holds that you do not, what you hold that
upstream withdrew, and which of your values upstream now disagrees with.

Skip both for values only people type and nobody disputes (a post's body, a
user's display name). Provenance costs a table per model; it is not free
decoration.

## Steps

1. Install the block once: `hodor add provenance` (it brings the `ui` block's
   AssertedValue, ProvenancePanel and SchemaForm suggestion slot, and the
   asserter tables: `assertion_rule`, `assertion_agent`, `source`).
2. Generate or convert the model:
   - new: `hodor add model <Name> <fields> --asserted [field,...]` or
     `--mirrored [field,...]` — a bare flag covers every eligible field, a
     list narrows it;
   - existing: `hodor regen model <Name> --asserted` / `--mirrored`.
   The model's own contract, router, service and controller do not change.
   Siblings arrive instead: `<model>Claim` (claims + lineage tables),
   `<model>ClaimDecision` (decide many claims at once, with a note),
   `<model>Mirror` (source records, links, change ledger, `observe` /
   `settle`), `<model>MirrorChange` (what runs applied, and revert), and the
   review kinds the queue reads. `hodor sync` wires all of them.
3. Record claims through the generated service, never by writing the claims
   table directly. Every claim names **who** (`asRule(name, version)`,
   `asAgent(name, version)`, `asSource(key, name)` from the provenance
   controller — each returns a foreign key, one row per version), a
   **basis** (`asserted` / `inferred` / `suggested`), and a **confidence**
   (0–1, or `null` where a score means nothing). Cite the claims or records
   it was derived from as lineage.
4. An agent or a heuristic **suggests**; it never writes the row. A
   suggestion is inert until a person uses it; a dismissed value is not
   offered again. **Every decision is a person's claim with a note**: the
   queue requires one, and a decision on many items is all or none.
5. For a mirrored model, the app's ingester maps the supplier's payload to the
   model's field names — the framework never parses it — then calls
   `observe(sourceId, records, runStartedAt)` and
   `settle(sourceId, { seenAt: runStartedAt, maxWithdrawShare })`. Pick
   `maxWithdrawShare` deliberately: a truncated download must fail the run,
   not read as mass withdrawal. A field a person or rule holds is **not**
   overwritten: the feed's value arrives as a source suggestion and the held
   claim is marked contested.
6. **`settle` only touches LINKED records.** If your ingest creates records
   itself, it already knows which upstream record each one is, so link them in
   the same run, before `settle`: `linkMany(sourceId, [{ recordId, externalId
   }], { assertedBy: <the source or rule> }, actor)` (cli >= 3.63.0). It's
   idempotent, and it refuses rather than overwrites a second preferred link,
   returning those pairs in `refused`. Never write the link table yourself, and
   never leave an ingest's new records for a person to click through.
   **Converting a model that has its own crosswalk:** regen with
   `--mirrored`, observe the current snapshot, `linkMany` from your crosswalk,
   then settle. Unlinked should then be empty; hodor `docs/reference.md`,
   "Linking from an ingest", says what to expect. Your crosswalk stays how your
   SQL resolves numbers; the mirror's links are what settle and the queue use.
   A person links anything the ingest couldn't from the review queue
   (`/provenance/review`, Unlinked), or with `link(...)`.
   A routine upstream change applies by itself and shows under **Changed**,
   where a person can revert it, and the field is then held.
   Anything waiting on a person that isn't one field claim (a file to
   classify, a likely renumbering) is a **review kind** the app writes: see
   the provenance block's README, "Your own review kinds". Don't build a
   second review screen.
7. `pnpm db:generate && pnpm db:migrate`.

## Verification (all must pass)

- [ ] `pnpm typecheck`
- [ ] `pnpm lint` — `hodor check`'s `assertion-declared` / `mirror-declared`
      rules hold the table markers to their sibling tables
- [ ] `hodor sync --check` — `review.gen.ts` lists the model's review modules
- [ ] `pnpm dev`: a claimable field shows its value with suggestions and the
      provenance popover; the record's Provenance tab lists its claims;
      `/provenance/review` shows the model's slice
- [ ] Mirrored: one `observe` + `settle` against a test source applies an
      upstream change, and a second run with most records missing **fails**
      on the rail rather than withdrawing them
- [ ] Mirrored with an ingest that creates records: after one run, the
      queue's Unlinked list holds none of the records the ingest created
