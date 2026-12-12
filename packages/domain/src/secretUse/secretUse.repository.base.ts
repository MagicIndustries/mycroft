// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { secretUse, type SecretUseRow, type SecretUseInsert } from './secretUse.table.js';
import type { SecretUseQuery } from '@app/shared/secretUse/secretUse.schemas.js';

// THE ONLY WRITE PATH for the secretUse table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(secretUse);

function whereFrom(partial: Partial<SecretUseRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const secretUseRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<SecretUseRow | undefined> {
    const rows = await db.select().from(secretUse).where(and(eq(secretUse.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<SecretUseRow>): Promise<SecretUseRow | undefined> {
    const rows = await db.select().from(secretUse).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: SecretUseQuery): Promise<{ items: SecretUseRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(secretUse[query.sortBy]) : desc(secretUse[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${secretUse.purpose}) like ${match}`, sql`lower(${secretUse.outcome}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(secretUse).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(secretUse).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<SecretUseRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(secretUse)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<SecretUseRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<SecretUseInsert, 'createdBy'>, actor: Actor): Promise<SecretUseRow> {
    assertActor(actor);
    const [row] = await db.insert(secretUse).values({ ...data, createdBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<SecretUseInsert, 'createdBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(secretUse).values(rows.map((row) => ({ ...row, createdBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<SecretUseInsert>, actor: Actor): Promise<SecretUseRow | undefined> {
    assertActor(actor);
    await db.update(secretUse).set({ ...patch }).where(eq(secretUse.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<SecretUseRow>, patch: Partial<SecretUseInsert>, _actor: Actor): Promise<number> {
    const result = await db.update(secretUse).set({ ...patch }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(secretUse).where(eq(secretUse.id, id));
    } catch (error) {
      throw referentialConflict(error, 'secretUse', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<SecretUseRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: secretUse.id }).from(secretUse).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
