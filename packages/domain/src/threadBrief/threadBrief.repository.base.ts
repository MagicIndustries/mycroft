// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { threadBrief, type ThreadBriefRow, type ThreadBriefInsert } from './threadBrief.table.js';
import type { ThreadBriefQuery } from '@app/shared/threadBrief/threadBrief.schemas.js';

// THE ONLY WRITE PATH for the threadBrief table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(threadBrief);

function whereFrom(partial: Partial<ThreadBriefRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const threadBriefRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<ThreadBriefRow | undefined> {
    const rows = await db.select().from(threadBrief).where(and(eq(threadBrief.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<ThreadBriefRow>): Promise<ThreadBriefRow | undefined> {
    const rows = await db.select().from(threadBrief).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: ThreadBriefQuery): Promise<{ items: ThreadBriefRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(threadBrief[query.sortBy]) : desc(threadBrief[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${threadBrief.summary}) like ${match}`, sql`lower(${threadBrief.wants}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(threadBrief).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(threadBrief).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<ThreadBriefRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(threadBrief)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<ThreadBriefRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<ThreadBriefInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<ThreadBriefRow> {
    assertActor(actor);
    const [row] = await db.insert(threadBrief).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<ThreadBriefInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(threadBrief).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<ThreadBriefInsert>, actor: Actor): Promise<ThreadBriefRow | undefined> {
    assertActor(actor);
    await db.update(threadBrief).set({ ...patch, updatedBy: actor.id }).where(eq(threadBrief.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<ThreadBriefRow>, patch: Partial<ThreadBriefInsert>, actor: Actor): Promise<number> {
    const result = await db.update(threadBrief).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(threadBrief).where(eq(threadBrief.id, id));
    } catch (error) {
      throw referentialConflict(error, 'threadBrief', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<ThreadBriefRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: threadBrief.id }).from(threadBrief).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
