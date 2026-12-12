import type { Actor } from '@hodor/core';
import { events } from '#events';
import { secrets } from '#providers';
import type { SecretDescribe, SecretStore } from '@app/shared/secret/secret.schemas.js';
import { secretGrantService } from '../secretGrant/secretGrant.service.js';
import { secretUseService } from '../secretUse/secretUse.service.js';
import { secretRepository as repo } from './secret.repository.js';
import { secretServiceBase as base } from './secret.service.base.js';

// Owned forever — hodor never touches this file.
//
// A secret is a credential Mycroft holds for an outside service. The record
// here says what it is: the service, the level of access it carries, and the
// organisation, project and environment it belongs to. The value is held by a
// secrets adapter and reached through `ref`. Values are written once and
// rotated; they are read only by `reveal`, which records every use.

export type SecretProblem = { error: string };
type SecretRow = NonNullable<Awaited<ReturnType<typeof base.findById>>>;

const NAME_TAKEN = 'Another secret already has that name.';
const RETIRED = 'That secret has been retired; its value is gone.';

/** The record without the adapter's reference, which is all that leaves the domain by default. */
export function summaryOf(row: SecretRow) {
  const { ref: _ref, ...summary } = row;
  return summary;
}

export const secretService = {
  ...base,
  // -- custom domain methods below --
  findAll: () => repo.findAll(),

  /** Hold a new value and record what it is. */
  async store(input: SecretStore, actor: Actor): Promise<SecretRow | SecretProblem> {
    if (await base.exists({ name: input.name })) return { error: NAME_TAKEN };
    const adapter = secrets.adapter();
    const { value, ...described } = input;
    const ref = await adapter.put(value, { name: input.name });
    try {
      return await base.create(
        { ...described, provider: adapter.name, ref, rotatedAt: null, retiredAt: null },
        actor,
      );
    } catch (error) {
      // The record was not written, so nothing would ever point at the value.
      await adapter.remove(ref).catch(() => {});
      throw error;
    }
  },

  /** Change what a secret is said to be. Its value and where it is held do not change. */
  async describe(
    id: number,
    patch: SecretDescribe,
    actor: Actor,
  ): Promise<SecretRow | SecretProblem | undefined> {
    const row = await base.findById(id);
    if (!row) return undefined;
    if (patch.name !== undefined && patch.name !== row.name) {
      if (await base.exists({ name: patch.name })) return { error: NAME_TAKEN };
    }
    return base.update(id, patch, actor);
  },

  /** Replace the value. Whoever holds the old one keeps a value that no longer matches. */
  async rotate(
    id: number,
    value: string,
    actor: Actor,
    now = new Date(),
  ): Promise<SecretRow | SecretProblem | undefined> {
    const row = await base.findById(id);
    if (!row) return undefined;
    if (row.retiredAt) return { error: RETIRED };
    const ref = await secrets.adapter(row.provider).replace(row.ref, value, { name: row.name });
    const updated = await base.update(id, { ref, rotatedAt: now }, actor);
    await events.emit('secret.rotated', { id, actor: actor.id });
    return updated;
  },

  /** Move a value to another adapter. Nothing that uses the secret changes. */
  async move(id: number, provider: string, actor: Actor) {
    const row = await base.findById(id);
    if (!row) return undefined;
    if (row.provider === provider || row.retiredAt) return row;
    const from = secrets.adapter(row.provider);
    const to = secrets.adapter(provider);
    const ref = await to.put(await from.get(row.ref), { name: row.name });
    const updated = await base.update(id, { provider: to.name, ref }, actor);
    await from.remove(row.ref).catch(() => {});
    return updated;
  },

  /**
   * Give up a secret's value and keep its record. This is how a secret that
   * has been granted or used is put away: its usage log still says what it was.
   */
  async retire(id: number, actor: Actor, now = new Date()) {
    const row = await base.findById(id);
    if (!row) return undefined;
    if (row.retiredAt) return row;
    await secrets
      .adapter(row.provider)
      .remove(row.ref)
      .catch(() => {});
    return base.update(id, { ref: '', retiredAt: now }, actor);
  },

  /** Forget a secret: the record, and the value its adapter holds. */
  async remove(id: number, actor: Actor) {
    const row = await base.findById(id);
    if (!row) return false;
    const removed = await base.remove(id, actor);
    if (removed && !row.retiredAt)
      await secrets
        .adapter(row.provider)
        .remove(row.ref)
        .catch(() => {});
    return removed;
  },

  /**
   * The value itself, for one stated purpose. A session gets it only while it
   * holds a grant; either way the attempt is written to the usage log before
   * anything is returned.
   */
  async reveal(
    id: number,
    use: { session_id: number | null; purpose: string },
    actor: Actor,
  ): Promise<{ value: string } | SecretProblem | undefined> {
    const row = await base.findById(id);
    if (!row) return undefined;
    const granted =
      !row.retiredAt &&
      (use.session_id === null ||
        (await secretGrantService.findLive(id, use.session_id)) !== undefined);
    await secretUseService.create(
      {
        secret_id: id,
        session_id: use.session_id,
        purpose: use.purpose,
        outcome: granted ? 'used' : 'refused',
      },
      actor,
    );
    if (row.retiredAt) return { error: RETIRED };
    if (!granted) return { error: 'This session has not been granted that secret.' };
    return { value: await secrets.adapter(row.provider).get(row.ref) };
  },
};
