import { and, asc, eq, isNull } from 'drizzle-orm';
import { db } from '#db';
import { account, type AccountRow } from './account.table.js';
import { accountRepositoryBase as base } from './account.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// account table; override base methods by redefining them (base.method() delegates).

export const accountRepository = {
  ...base,
  // -- custom queries below --
  /** Every account, oldest first. */
  findAll: (): Promise<AccountRow[]> => db.select().from(account).orderBy(asc(account.id)),
  /** The Anthropic account this machine's Claude Code is logged in to by default: the one with no login folder of its own. */
  async findDefaultLogin(): Promise<AccountRow | undefined> {
    const [row] = await db
      .select()
      .from(account)
      .where(and(eq(account.provider, 'anthropic'), isNull(account.configDir)))
      .orderBy(asc(account.id))
      .limit(1);
    return row;
  },
};
