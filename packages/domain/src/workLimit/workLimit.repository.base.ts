// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { workLimit, type WorkLimitRow, type WorkLimitInsert } from './workLimit.table.js';
import type { WorkLimitQuery } from '@app/shared/workLimit/workLimit.schemas.js';

// THE ONLY WRITE PATH for the workLimit table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(workLimit);

function whereFrom(partial: Partial<WorkLimitRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const workLimitRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<WorkLimitRow | undefined> {
    const rows = await db.select().from(workLimit).where(and(eq(workLimit.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<WorkLimitRow>): Promise<WorkLimitRow | undefined> {
    const rows = await db.select().from(workLimit).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: WorkLimitQuery): Promise<{ items: WorkLimitRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(workLimit[query.sortBy]) : desc(workLimit[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${workLimit.name}) like ${match}`, sql`lower(${workLimit.kind}) like ${match}`, sql`lower(${workLimit.status}) like ${match}`, sql`lower(${workLimit.source}) like ${match}`, sql`lower(${workLimit.reason}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(workLimit).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(workLimit).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<WorkLimitRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(workLimit)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<WorkLimitRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<WorkLimitInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<WorkLimitRow> {
    assertActor(actor);
    const [row] = await db.insert(workLimit).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<WorkLimitInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(workLimit).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<WorkLimitInsert>, actor: Actor): Promise<WorkLimitRow | undefined> {
    assertActor(actor);
    await db.update(workLimit).set({ ...patch, updatedBy: actor.id }).where(eq(workLimit.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<WorkLimitRow>, patch: Partial<WorkLimitInsert>, actor: Actor): Promise<number> {
    const result = await db.update(workLimit).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(workLimit).where(eq(workLimit.id, id));
    } catch (error) {
      throw referentialConflict(error, 'workLimit', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<WorkLimitRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: workLimit.id }).from(workLimit).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
