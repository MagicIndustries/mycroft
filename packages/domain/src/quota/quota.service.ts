import { type Actor, createSystemActor } from '@hodor/core';
import type { AccountQuota } from '@app/shared/quotaReading/accountQuota.js';
import { accountService } from '../account/account.service.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { quotaReadingService } from '../quotaReading/quotaReading.service.js';
import { isNews, readRateLimits } from './quota.js';

// How much of each account's limits is used, as far as Mycroft has been told.
// Today the only source is Claude Code: a session's status line input carries
// the subscription's five-hour and seven-day figures for the account the
// session is logged in as.

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  system ??= createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

// The account Claude Code sessions use when nothing says otherwise: whatever
// this machine is logged in as. Made the first time a reading arrives, so the
// reading has somewhere to go; the operator names it and adds the others.
let standing: Promise<number> | null = null;
function defaultAccountId(): Promise<number> {
  standing ??= (async () => {
    const found = await accountService.findDefaultLogin();
    if (found) return found.id;
    const made = await accountService.create(
      {
        name: "Claude (this machine's login)",
        provider: 'anthropic',
        kind: 'subscription',
        plan: null,
        configDir: null,
        usage: 'claude_code',
        notes:
          'Made by Mycroft when the first usage reading arrived. It is whichever Claude account this machine is logged in to by default; rename it, and say its plan.',
      },
      await systemActor(),
    );
    return made.id;
  })();
  standing.catch(() => {
    standing = null;
  });
  return standing;
}

export const quotaService = {
  /** A status line input from a session: keep what it says about its account's limits, when that is news. */
  async fromStatusLine(externalId: string | null, body: Record<string, unknown>): Promise<void> {
    const readings = readRateLimits(body);
    if (readings.length === 0) return;
    const actor = await systemActor();
    const session = externalId ? await agentSessionService.findOne({ externalId }) : undefined;
    const account_id = session?.account_id ?? (await defaultAccountId());
    // A session is on record as using the account its readings are for.
    if (session && session.account_id === null)
      await agentSessionService.update(session.id, { account_id }, actor);
    const latest = await quotaReadingService.findLatest([account_id]);
    for (const reading of readings) {
      const last = latest.find((r) => r.period === reading.period);
      if (!isNews(last, reading)) continue;
      await quotaReadingService.create(
        { account_id, session_id: session?.id ?? null, ...reading },
        actor,
      );
    }
  },

  /** Every account, with the latest reading of each of its windows. */
  async standing(): Promise<AccountQuota[]> {
    const accounts = await accountService.findAll();
    const latest = await quotaReadingService.findLatest(accounts.map((a) => a.id));
    return accounts.map((a) => ({
      account_id: a.id,
      name: a.name,
      provider: a.provider,
      plan: a.plan,
      windows: latest
        .filter((r) => r.account_id === a.id)
        .map((r) => ({
          period: r.period,
          usedPercent: r.usedPercent,
          resetsAt: r.resetsAt,
          readAt: r.createdAt,
        })),
    }));
  },
};
