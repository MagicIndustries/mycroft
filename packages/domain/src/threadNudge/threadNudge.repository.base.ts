// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { threadNudge, type ThreadNudgeRow, type ThreadNudgeInsert } from './threadNudge.table.js';
import type { ThreadNudgeQuery } from '@app/shared/threadNudge/threadNudge.schemas.js';

// THE ONLY WRITE PATH for the threadNudge table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(threadNudge);

function whereFrom(partial: Partial<ThreadNudgeRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const threadNudgeRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<ThreadNudgeRow | undefined> {
    const rows = await db.select().from(threadNudge).where(and(eq(threadNudge.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<ThreadNudgeRow>): Promise<ThreadNudgeRow | undefined> {
    const rows = await db.select().from(threadNudge).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: ThreadNudgeQuery): Promise<{ items: ThreadNudgeRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(threadNudge[query.sortBy]) : desc(threadNudge[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${threadNudge.kind}) like ${match}`, sql`lower(${threadNudge.source}) like ${match}`, sql`lower(${threadNudge.title}) like ${match}`, sql`lower(${threadNudge.relation}) like ${match}`, sql`lower(${threadNudge.reason}) like ${match}`, sql`lower(${threadNudge.draft}) like ${match}`, sql`lower(${threadNudge.outcome}) like ${match}`, sql`lower(${threadNudge.model}) like ${match}`, sql`lower(${threadNudge.purpose}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(threadNudge).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(threadNudge).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<ThreadNudgeRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(threadNudge)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<ThreadNudgeRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<ThreadNudgeInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<ThreadNudgeRow> {
    assertActor(actor);
    const [row] = await db.insert(threadNudge).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<ThreadNudgeInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(threadNudge).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<ThreadNudgeInsert>, actor: Actor): Promise<ThreadNudgeRow | undefined> {
    assertActor(actor);
    await db.update(threadNudge).set({ ...patch, updatedBy: actor.id }).where(eq(threadNudge.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<ThreadNudgeRow>, patch: Partial<ThreadNudgeInsert>, actor: Actor): Promise<number> {
    const result = await db.update(threadNudge).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(threadNudge).where(eq(threadNudge.id, id));
    } catch (error) {
      throw referentialConflict(error, 'threadNudge', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<ThreadNudgeRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: threadNudge.id }).from(threadNudge).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
