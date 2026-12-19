// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { quotaReading, type QuotaReadingRow, type QuotaReadingInsert } from './quotaReading.table.js';
import type { QuotaReadingQuery } from '@app/shared/quotaReading/quotaReading.schemas.js';

// THE ONLY WRITE PATH for the quotaReading table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(quotaReading);

function whereFrom(partial: Partial<QuotaReadingRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const quotaReadingRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<QuotaReadingRow | undefined> {
    const rows = await db.select().from(quotaReading).where(and(eq(quotaReading.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<QuotaReadingRow>): Promise<QuotaReadingRow | undefined> {
    const rows = await db.select().from(quotaReading).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: QuotaReadingQuery): Promise<{ items: QuotaReadingRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(quotaReading[query.sortBy]) : desc(quotaReading[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${quotaReading.period}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(quotaReading).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(quotaReading).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<QuotaReadingRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(quotaReading)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<QuotaReadingRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<QuotaReadingInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<QuotaReadingRow> {
    assertActor(actor);
    const [row] = await db.insert(quotaReading).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<QuotaReadingInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(quotaReading).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<QuotaReadingInsert>, actor: Actor): Promise<QuotaReadingRow | undefined> {
    assertActor(actor);
    await db.update(quotaReading).set({ ...patch, updatedBy: actor.id }).where(eq(quotaReading.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<QuotaReadingRow>, patch: Partial<QuotaReadingInsert>, actor: Actor): Promise<number> {
    const result = await db.update(quotaReading).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(quotaReading).where(eq(quotaReading.id, id));
    } catch (error) {
      throw referentialConflict(error, 'quotaReading', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<QuotaReadingRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: quotaReading.id }).from(quotaReading).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
