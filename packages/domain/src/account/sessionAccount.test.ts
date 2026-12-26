import { describe, expect, it } from 'vitest';
import { type AccountFacts, chooseAccount, signedIn } from './sessionAccount.js';

const NOW = new Date('2026-12-26T03:00:00Z');
const acct = (over: Partial<AccountFacts>): AccountFacts => ({
  id: 1,
  name: 'A',
  provider: 'anthropic',
  kind: 'subscription',
  usage: 'claude_code',
  login: null,
  configDir: null,
  limitedUntil: null,
  spillAt: 80,
  used: null,
  live: 0,
  ...over,
});

describe('the account a session runs on', () => {
  it('counts only accounts something on this machine is signed in to', () => {
    const accounts = [
      acct({ id: 1, login: 'Toby@example.com' }),
      acct({ id: 2, configDir: '/a/dev' }),
      acct({ id: 3, login: 'other@example.com' }),
      acct({ id: 4, provider: 'openai', configDir: '/x' }),
      acct({ id: 5, usage: 'none', configDir: '/y' }),
    ];
    expect(signedIn(accounts, 'toby@example.com').map((a) => a.id)).toEqual([1, 2]);
    expect(signedIn(accounts, null).map((a) => a.id)).toEqual([2]);
  });

  it('takes the least used, and spreads by sessions running when nothing has been read', () => {
    const a = acct({ id: 1, used: 40 });
    const b = acct({ id: 2, used: 10 });
    expect(chooseAccount([a, b], NOW)?.account.id).toBe(2);
    const c = acct({ id: 1, live: 3 });
    const d = acct({ id: 2, live: 1 });
    expect(chooseAccount([c, d], NOW)?.account.id).toBe(2);
    expect(chooseAccount([acct({ id: 2 }), acct({ id: 1 })], NOW)?.account.id).toBe(1);
  });

  it('puts an account past its spill point last, and says so only when every one is', () => {
    const past = acct({ id: 1, used: 90 });
    const under = acct({ id: 2, used: 70, live: 5 });
    expect(chooseAccount([past, under], NOW)).toEqual({ account: under, spill: null });
    const both = chooseAccount([past, acct({ id: 2, used: 95 })], NOW);
    expect(both?.account.id).toBe(1);
    expect(both?.spill).toMatch(/past its spill point of 80%/);
  });

  it('leaves out an account that hit its limit until the limit passes', () => {
    const hit = acct({ id: 1, limitedUntil: new Date('2026-12-26T05:00:00Z') });
    const free = acct({ id: 2, used: 99, spillAt: null });
    expect(chooseAccount([hit, free], NOW)?.account.id).toBe(2);
    const passed = acct({ id: 1, limitedUntil: new Date('2026-12-26T02:00:00Z') });
    expect(chooseAccount([passed, free], NOW)?.account.id).toBe(1);
    const all = chooseAccount([hit], NOW);
    expect(all?.account.id).toBe(1);
    expect(all?.spill).toMatch(/hit its usage limit/);
    expect(chooseAccount([], NOW)).toBeNull();
  });
});
