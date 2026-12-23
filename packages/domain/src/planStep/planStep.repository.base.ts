// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { planStep, type PlanStepRow, type PlanStepInsert } from './planStep.table.js';
import type { PlanStepQuery } from '@app/shared/planStep/planStep.schemas.js';

// THE ONLY WRITE PATH for the planStep table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(planStep);

function whereFrom(partial: Partial<PlanStepRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const planStepRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<PlanStepRow | undefined> {
    const rows = await db.select().from(planStep).where(and(eq(planStep.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<PlanStepRow>): Promise<PlanStepRow | undefined> {
    const rows = await db.select().from(planStep).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: PlanStepQuery): Promise<{ items: PlanStepRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(planStep[query.sortBy]) : desc(planStep[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${planStep.key}) like ${match}`, sql`lower(${planStep.title}) like ${match}`, sql`lower(${planStep.ask}) like ${match}`, sql`lower(${planStep.purpose}) like ${match}`, sql`lower(${planStep.model}) like ${match}`, sql`lower(${planStep.state}) like ${match}`, sql`lower(${planStep.result}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(planStep).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(planStep).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<PlanStepRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(planStep)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<PlanStepRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<PlanStepInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<PlanStepRow> {
    assertActor(actor);
    const [row] = await db.insert(planStep).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<PlanStepInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(planStep).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<PlanStepInsert>, actor: Actor): Promise<PlanStepRow | undefined> {
    assertActor(actor);
    await db.update(planStep).set({ ...patch, updatedBy: actor.id }).where(eq(planStep.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<PlanStepRow>, patch: Partial<PlanStepInsert>, actor: Actor): Promise<number> {
    const result = await db.update(planStep).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(planStep).where(eq(planStep.id, id));
    } catch (error) {
      throw referentialConflict(error, 'planStep', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<PlanStepRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: planStep.id }).from(planStep).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
