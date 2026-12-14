// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { threadEntry, type ThreadEntryRow, type ThreadEntryInsert } from './threadEntry.table.js';
import type { ThreadEntryQuery } from '@app/shared/threadEntry/threadEntry.schemas.js';

// THE ONLY WRITE PATH for the threadEntry table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(threadEntry);

function whereFrom(partial: Partial<ThreadEntryRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const threadEntryRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<ThreadEntryRow | undefined> {
    const rows = await db.select().from(threadEntry).where(and(eq(threadEntry.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<ThreadEntryRow>): Promise<ThreadEntryRow | undefined> {
    const rows = await db.select().from(threadEntry).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: ThreadEntryQuery): Promise<{ items: ThreadEntryRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(threadEntry[query.sortBy]) : desc(threadEntry[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${threadEntry.kind}) like ${match}`, sql`lower(${threadEntry.body}) like ${match}`, sql`lower(${threadEntry.outcome}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(threadEntry).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(threadEntry).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<ThreadEntryRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(threadEntry)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<ThreadEntryRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<ThreadEntryInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<ThreadEntryRow> {
    assertActor(actor);
    const [row] = await db.insert(threadEntry).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<ThreadEntryInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(threadEntry).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<ThreadEntryInsert>, actor: Actor): Promise<ThreadEntryRow | undefined> {
    assertActor(actor);
    await db.update(threadEntry).set({ ...patch, updatedBy: actor.id }).where(eq(threadEntry.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<ThreadEntryRow>, patch: Partial<ThreadEntryInsert>, actor: Actor): Promise<number> {
    const result = await db.update(threadEntry).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(threadEntry).where(eq(threadEntry.id, id));
    } catch (error) {
      throw referentialConflict(error, 'threadEntry', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<ThreadEntryRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: threadEntry.id }).from(threadEntry).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
