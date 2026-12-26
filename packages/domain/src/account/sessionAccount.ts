// Which Claude account a new Claude Code session runs on. Pure: the facts are
// gathered by quotaService.pickAccount.
//
// An account can carry sessions when it is an Anthropic subscription used for
// Claude Code and something on this machine is signed in to it: its own login
// folder (CLAUDE_CONFIG_DIR, the operator signs in there once), or this
// machine's default login when the account's address is that login. The
// operator signed the second account in on 2026-12-26.
//
// Of those, one that hit its usage limit is left out until the limit passes.
// The rest are ranked: under the spill point before past it, then the least
// used (the highest of its live windows; never read counts as unused), then
// the fewest sessions running on it now, so work is spread while readings are
// missing, then the oldest record. A session that has started keeps its
// account: resuming under another organisation fails (2026-12-18).

export interface AccountFacts {
  id: number;
  name: string;
  provider: string;
  kind: string;
  usage: string;
  login: string | null;
  configDir: string | null;
  limitedUntil: Date | null;
  spillAt: number | null;
  /** The highest used percent of its windows that have not started again; null when never read. */
  used: number | null;
  /** Sessions on it that have not ended. */
  live: number;
}

export interface AccountChoice {
  account: AccountFacts;
  /** In words, when even the chosen account is past its spill point or full. */
  spill: string | null;
}

/** The accounts something on this machine is signed in to, for Claude Code sessions. */
export function signedIn(accounts: AccountFacts[], machineLogin: string | null): AccountFacts[] {
  return accounts.filter(
    (a) =>
      a.provider === 'anthropic' &&
      a.kind === 'subscription' &&
      a.usage === 'claude_code' &&
      (a.configDir !== null ||
        (machineLogin !== null && a.login?.toLowerCase() === machineLogin.toLowerCase())),
  );
}

const over = (a: AccountFacts) => a.spillAt !== null && a.used !== null && a.used >= a.spillAt;
const full = (a: AccountFacts, now: Date) => a.limitedUntil !== null && a.limitedUntil > now;
const time = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export function chooseAccount(candidates: AccountFacts[], now: Date): AccountChoice | null {
  if (candidates.length === 0) return null;
  const open = candidates.filter((a) => !full(a, now));
  if (open.length === 0) {
    // All of them are full: the one free soonest, said so.
    const first = [...candidates].sort(
      (a, b) => (a.limitedUntil?.getTime() ?? 0) - (b.limitedUntil?.getTime() ?? 0),
    )[0] as AccountFacts;
    return {
      account: first,
      spill: `${first.name} hit its usage limit and is treated as full until ${time(first.limitedUntil as Date)}`,
    };
  }
  const ranked = [...open].sort(
    (a, b) =>
      Number(over(a)) - Number(over(b)) ||
      (a.used ?? 0) - (b.used ?? 0) ||
      a.live - b.live ||
      a.id - b.id,
  );
  const account = ranked[0] as AccountFacts;
  return {
    account,
    spill: over(account)
      ? `${account.name} is at ${account.used}% of its limits, past its spill point of ${account.spillAt}%`
      : null,
  };
}
