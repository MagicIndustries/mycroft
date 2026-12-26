import { type Actor, createSystemActor } from '@hodor/core';
import type { AccountQuota } from '@app/shared/quotaReading/accountQuota.js';
import { accountService } from '../account/account.service.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { type AccountChoice, chooseAccount, signedIn } from '../account/sessionAccount.js';
import { claudeCode } from '../bridge/claudeCode.js';
import { quotaReadingService } from '../quotaReading/quotaReading.service.js';
import { isNews, limitedUntil, readRateLimits } from './quota.js';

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
    // Which account that is, is asked of Claude Code: the address it is signed
    // in as picks the record. Accounts are then told apart however many there
    // are with one provider.
    const login = await claudeCode.login();
    const known = login ? await accountService.findByLogin(login.email) : undefined;
    if (known) return known.id;
    const unnamed = await accountService.findDefaultLogin();
    if (unnamed) {
      if (login)
        await accountService.update(unnamed.id, { login: login.email }, await systemActor());
      return unnamed.id;
    }
    const made = await accountService.create(
      {
        name: login ? `Claude (${login.email})` : "Claude (this machine's login)",
        provider: 'anthropic',
        kind: 'subscription',
        plan: login?.plan ?? null,
        configDir: null,
        usage: 'claude_code',
        organisation_id: null,
        login: login?.email ?? null,
        budgetAmount: null,
        budgetUnit: null,
        spillAt: null,
        limitedUntil: null,
        notes:
          'Made by Mycroft when the first usage reading arrived: the Claude account this machine is signed in to. Rename it, and say whose it is.',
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

/** The highest used percent of an account's windows that have not started again; null when never read. */
async function usedNow(accountIds: number[], now: Date): Promise<Map<number, number>> {
  const used = new Map<number, number>();
  for (const r of await quotaReadingService.findLatest(accountIds)) {
    if (r.resetsAt !== null && r.resetsAt <= now) continue;
    used.set(r.account_id, Math.max(used.get(r.account_id) ?? 0, r.usedPercent));
  }
  return used;
}

export const quotaService = {
  /**
   * The account a new Claude Code session runs on, of those this machine is
   * signed in to (see account/sessionAccount.ts), with words when even that
   * one is past its spill point or full. Null when no account is on record as
   * signed in: the session then runs on this machine's login, unrecorded.
   */
  async pickAccount(now = new Date()): Promise<AccountChoice | null> {
    const fallback = await defaultAccountId().catch(() => null);
    const accounts = await accountService.findAll();
    const login = await claudeCode.login();
    const candidates = signedIn(
      accounts.map((a) => ({
        id: a.id,
        name: a.name,
        provider: a.provider,
        kind: a.kind,
        usage: a.usage,
        // The account standing for this machine's login counts as signed in
        // even before its address is filled in.
        login: a.id === fallback && a.configDir === null ? (login?.email ?? a.login) : a.login,
        configDir: a.configDir,
        limitedUntil: a.limitedUntil,
        spillAt: a.spillAt,
        used: null,
        live: 0,
      })),
      login?.email ?? null,
    );
    const used = await usedNow(
      candidates.map((a) => a.id),
      now,
    );
    const live = new Map<number, number>();
    for (const s of await agentSessionService.findLive()) {
      if (s.kind !== 'claude_code') continue;
      const id = s.account_id ?? fallback;
      if (id !== null) live.set(id, (live.get(id) ?? 0) + 1);
    }
    return chooseAccount(
      candidates.map((a) => ({ ...a, used: used.get(a.id) ?? null, live: live.get(a.id) ?? 0 })),
      now,
    );
  },

  /** Each account's login folder on this machine, by account; accounts on the default login have none. */
  async accountFolders(): Promise<Map<number, string>> {
    return new Map(
      (await accountService.findAll()).flatMap((a) =>
        a.configDir ? [[a.id, a.configDir] as const] : [],
      ),
    );
  },

  /** The login folder a session runs under; null for this machine's default login. */
  async folderOf(session: { account_id: number | null }): Promise<string | null> {
    if (session.account_id === null) return null;
    return (await accountService.findById(session.account_id))?.configDir ?? null;
  },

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

  /**
   * Whether the account this machine's Claude Code sessions run on is past its
   * spill point, in words for the record; null when it is not, has no spill
   * point, or has not been read. A window that has started again since it was
   * read is not counted.
   */
  async spilling(now = new Date()): Promise<string | null> {
    // With more than one account signed in, the work spills only when the
    // account it would run on does, that is when every one of them is past.
    const picked = await this.pickAccount(now).catch(() => null);
    if (picked) return picked.spill;
    const account = await accountService.findById(await defaultAccountId());
    if (!account) return null;
    // A limit that was hit outranks any reading: the account is full until it passes.
    if (account.limitedUntil && account.limitedUntil > now)
      return `${account.name} hit its usage limit and is treated as full until ${account.limitedUntil.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
    if (account.spillAt === null) return null;
    const live = (await quotaReadingService.findLatest([account.id])).filter(
      (r) => r.resetsAt === null || r.resetsAt > now,
    );
    const over = live
      .filter((r) => r.usedPercent >= (account.spillAt as number))
      .sort((a, b) => b.usedPercent - a.usedPercent)[0];
    if (!over) return null;
    return `${account.name} is at ${over.usedPercent}% of its ${over.period === 'five_hour' ? 'five hours' : 'week'}, past its spill point of ${account.spillAt}%`;
  },

  /**
   * A session was stopped by its account's usage limit. The account is marked
   * full until its next window starts, so work is routed away from it at once
   * and not only when the next reading arrives. Returns the account's name.
   */
  async limitHit(externalId: string | null, now = new Date()): Promise<string | null> {
    const session = externalId ? await agentSessionService.findOne({ externalId }) : undefined;
    const account = await accountService.findById(
      session?.account_id ?? (await defaultAccountId()),
    );
    if (!account) return null;
    const latest = await quotaReadingService.findLatest([account.id]);
    await accountService.update(
      account.id,
      {
        limitedUntil: limitedUntil(
          latest.map((r) => r.resetsAt),
          now,
        ),
      },
      await systemActor(),
    );
    return account.name;
  },

  /** A different sign-in may be in use: ask Claude Code again next time. */
  forgetLogin(): void {
    standing = null;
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
