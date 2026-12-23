// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { plan, type PlanRow, type PlanInsert } from './plan.table.js';
import type { PlanQuery } from '@app/shared/plan/plan.schemas.js';

// THE ONLY WRITE PATH for the plan table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(plan);

function whereFrom(partial: Partial<PlanRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const planRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<PlanRow | undefined> {
    const rows = await db.select().from(plan).where(and(eq(plan.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<PlanRow>): Promise<PlanRow | undefined> {
    const rows = await db.select().from(plan).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: PlanQuery): Promise<{ items: PlanRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(plan[query.sortBy]) : desc(plan[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${plan.status}) like ${match}`, sql`lower(${plan.note}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(plan).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(plan).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<PlanRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(plan)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<PlanRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<PlanInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<PlanRow> {
    assertActor(actor);
    const [row] = await db.insert(plan).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<PlanInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(plan).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<PlanInsert>, actor: Actor): Promise<PlanRow | undefined> {
    assertActor(actor);
    await db.update(plan).set({ ...patch, updatedBy: actor.id }).where(eq(plan.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<PlanRow>, patch: Partial<PlanInsert>, actor: Actor): Promise<number> {
    const result = await db.update(plan).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(plan).where(eq(plan.id, id));
    } catch (error) {
      throw referentialConflict(error, 'plan', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<PlanRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: plan.id }).from(plan).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
