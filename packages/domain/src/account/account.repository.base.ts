// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { account, type AccountRow, type AccountInsert } from './account.table.js';
import type { AccountQuery } from '@app/shared/account/account.schemas.js';

// THE ONLY WRITE PATH for the account table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(account);

function whereFrom(partial: Partial<AccountRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const accountRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<AccountRow | undefined> {
    const rows = await db.select().from(account).where(and(eq(account.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<AccountRow>): Promise<AccountRow | undefined> {
    const rows = await db.select().from(account).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: AccountQuery): Promise<{ items: AccountRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(account[query.sortBy]) : desc(account[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${account.name}) like ${match}`, sql`lower(${account.provider}) like ${match}`, sql`lower(${account.kind}) like ${match}`, sql`lower(${account.plan}) like ${match}`, sql`lower(${account.configDir}) like ${match}`, sql`lower(${account.usage}) like ${match}`, sql`lower(${account.notes}) like ${match}`, sql`lower(${account.login}) like ${match}`, sql`lower(${account.budgetUnit}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(account).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(account).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<AccountRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(account)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<AccountRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<AccountInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<AccountRow> {
    assertActor(actor);
    const [row] = await db.insert(account).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<AccountInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(account).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<AccountInsert>, actor: Actor): Promise<AccountRow | undefined> {
    assertActor(actor);
    await db.update(account).set({ ...patch, updatedBy: actor.id }).where(eq(account.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<AccountRow>, patch: Partial<AccountInsert>, actor: Actor): Promise<number> {
    const result = await db.update(account).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(account).where(eq(account.id, id));
    } catch (error) {
      throw referentialConflict(error, 'account', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<AccountRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: account.id }).from(account).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
