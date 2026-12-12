// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { workRequest, type WorkRequestRow, type WorkRequestInsert } from './workRequest.table.js';
import type { WorkRequestQuery } from '@app/shared/workRequest/workRequest.schemas.js';

// THE ONLY WRITE PATH for the workRequest table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(workRequest);

function whereFrom(partial: Partial<WorkRequestRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const workRequestRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<WorkRequestRow | undefined> {
    const rows = await db.select().from(workRequest).where(and(eq(workRequest.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<WorkRequestRow>): Promise<WorkRequestRow | undefined> {
    const rows = await db.select().from(workRequest).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: WorkRequestQuery): Promise<{ items: WorkRequestRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(workRequest[query.sortBy]) : desc(workRequest[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${workRequest.title}) like ${match}`, sql`lower(${workRequest.body}) like ${match}`, sql`lower(${workRequest.state}) like ${match}`, sql`lower(${workRequest.result}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(workRequest).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(workRequest).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<WorkRequestRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(workRequest)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<WorkRequestRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<WorkRequestInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<WorkRequestRow> {
    assertActor(actor);
    const [row] = await db.insert(workRequest).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<WorkRequestInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(workRequest).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<WorkRequestInsert>, actor: Actor): Promise<WorkRequestRow | undefined> {
    assertActor(actor);
    await db.update(workRequest).set({ ...patch, updatedBy: actor.id }).where(eq(workRequest.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<WorkRequestRow>, patch: Partial<WorkRequestInsert>, actor: Actor): Promise<number> {
    const result = await db.update(workRequest).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(workRequest).where(eq(workRequest.id, id));
    } catch (error) {
      throw referentialConflict(error, 'workRequest', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<WorkRequestRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: workRequest.id }).from(workRequest).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
