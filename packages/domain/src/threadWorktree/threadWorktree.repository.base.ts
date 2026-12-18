// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { threadWorktree, type ThreadWorktreeRow, type ThreadWorktreeInsert } from './threadWorktree.table.js';
import type { ThreadWorktreeQuery } from '@app/shared/threadWorktree/threadWorktree.schemas.js';

// THE ONLY WRITE PATH for the threadWorktree table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(threadWorktree);

function whereFrom(partial: Partial<ThreadWorktreeRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const threadWorktreeRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<ThreadWorktreeRow | undefined> {
    const rows = await db.select().from(threadWorktree).where(and(eq(threadWorktree.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<ThreadWorktreeRow>): Promise<ThreadWorktreeRow | undefined> {
    const rows = await db.select().from(threadWorktree).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: ThreadWorktreeQuery): Promise<{ items: ThreadWorktreeRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(threadWorktree[query.sortBy]) : desc(threadWorktree[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${threadWorktree.name}) like ${match}`, sql`lower(${threadWorktree.tree}) like ${match}`, sql`lower(${threadWorktree.branch}) like ${match}`, sql`lower(${threadWorktree.baseSha}) like ${match}`, sql`lower(${threadWorktree.headSha}) like ${match}`, sql`lower(${threadWorktree.mainSha}) like ${match}`, sql`lower(${threadWorktree.conflicts}) like ${match}`, sql`lower(${threadWorktree.clashes}) like ${match}`, sql`lower(${threadWorktree.landedSha}) like ${match}`, sql`lower(${threadWorktree.untold}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(threadWorktree).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(threadWorktree).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<ThreadWorktreeRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(threadWorktree)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<ThreadWorktreeRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<ThreadWorktreeInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<ThreadWorktreeRow> {
    assertActor(actor);
    const [row] = await db.insert(threadWorktree).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<ThreadWorktreeInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(threadWorktree).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<ThreadWorktreeInsert>, actor: Actor): Promise<ThreadWorktreeRow | undefined> {
    assertActor(actor);
    await db.update(threadWorktree).set({ ...patch, updatedBy: actor.id }).where(eq(threadWorktree.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<ThreadWorktreeRow>, patch: Partial<ThreadWorktreeInsert>, actor: Actor): Promise<number> {
    const result = await db.update(threadWorktree).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(threadWorktree).where(eq(threadWorktree.id, id));
    } catch (error) {
      throw referentialConflict(error, 'threadWorktree', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<ThreadWorktreeRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: threadWorktree.id }).from(threadWorktree).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
