// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { workItem, type WorkItemRow, type WorkItemInsert } from './workItem.table.js';
import type { WorkItemQuery } from '@app/shared/workItem/workItem.schemas.js';

// THE ONLY WRITE PATH for the workItem table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(workItem);

function whereFrom(partial: Partial<WorkItemRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const workItemRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<WorkItemRow | undefined> {
    const rows = await db.select().from(workItem).where(and(eq(workItem.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<WorkItemRow>): Promise<WorkItemRow | undefined> {
    const rows = await db.select().from(workItem).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: WorkItemQuery): Promise<{ items: WorkItemRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(workItem[query.sortBy]) : desc(workItem[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${workItem.title}) like ${match}`, sql`lower(${workItem.state}) like ${match}`, sql`lower(${workItem.worker}) like ${match}`, sql`lower(${workItem.note}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(workItem).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(workItem).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<WorkItemRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(workItem)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<WorkItemRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<WorkItemInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<WorkItemRow> {
    assertActor(actor);
    const [row] = await db.insert(workItem).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<WorkItemInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(workItem).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<WorkItemInsert>, actor: Actor): Promise<WorkItemRow | undefined> {
    assertActor(actor);
    await db.update(workItem).set({ ...patch, updatedBy: actor.id }).where(eq(workItem.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<WorkItemRow>, patch: Partial<WorkItemInsert>, actor: Actor): Promise<number> {
    const result = await db.update(workItem).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(workItem).where(eq(workItem.id, id));
    } catch (error) {
      throw referentialConflict(error, 'workItem', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<WorkItemRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: workItem.id }).from(workItem).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
