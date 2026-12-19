import { and, asc, eq, isNull, sql } from 'drizzle-orm';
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
  /** The account signed in as this address, whatever its case. */
  async findByLogin(login: string): Promise<AccountRow | undefined> {
    const [row] = await db
      .select()
      .from(account)
      .where(eq(sql`lower(${account.login})`, login.toLowerCase()))
      .orderBy(asc(account.id))
      .limit(1);
    return row;
  },
  /** The Anthropic account this machine's Claude Code is logged in to by default, when nobody has yet said what it is signed in as: one with neither a login folder nor an address. */
  async findDefaultLogin(): Promise<AccountRow | undefined> {
    const [row] = await db
      .select()
      .from(account)
      .where(
        and(eq(account.provider, 'anthropic'), isNull(account.configDir), isNull(account.login)),
      )
      .orderBy(asc(account.id))
      .limit(1);
    return row;
  },
};
