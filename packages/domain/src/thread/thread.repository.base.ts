// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { thread, type ThreadRow, type ThreadInsert } from './thread.table.js';
import type { ThreadQuery } from '@app/shared/thread/thread.schemas.js';

// THE ONLY WRITE PATH for the thread table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(thread);

function whereFrom(partial: Partial<ThreadRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const threadRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<ThreadRow | undefined> {
    const rows = await db.select().from(thread).where(and(eq(thread.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<ThreadRow>): Promise<ThreadRow | undefined> {
    const rows = await db.select().from(thread).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: ThreadQuery): Promise<{ items: ThreadRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(thread[query.sortBy]) : desc(thread[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${thread.title}) like ${match}`, sql`lower(${thread.summary}) like ${match}`, sql`lower(${thread.relation}) like ${match}`, sql`lower(${thread.splitFrom}) like ${match}`, sql`lower(${thread.splitBy}) like ${match}`, sql`lower(${thread.model}) like ${match}`, sql`lower(${thread.owner}) like ${match}`, sql`lower(${thread.origin}) like ${match}`, sql`lower(${thread.purpose}) like ${match}`, sql`lower(${thread.kind}) like ${match}`, sql`lower(${thread.helperKey}) like ${match}`, sql`lower(${thread.attention}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(thread).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(thread).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<ThreadRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(thread)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<ThreadRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<ThreadInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<ThreadRow> {
    assertActor(actor);
    const [row] = await db.insert(thread).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<ThreadInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(thread).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<ThreadInsert>, actor: Actor): Promise<ThreadRow | undefined> {
    assertActor(actor);
    await db.update(thread).set({ ...patch, updatedBy: actor.id }).where(eq(thread.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<ThreadRow>, patch: Partial<ThreadInsert>, actor: Actor): Promise<number> {
    const result = await db.update(thread).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(thread).where(eq(thread.id, id));
    } catch (error) {
      throw referentialConflict(error, 'thread', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<ThreadRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: thread.id }).from(thread).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
