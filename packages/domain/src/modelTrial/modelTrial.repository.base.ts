// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { modelTrial, type ModelTrialRow, type ModelTrialInsert } from './modelTrial.table.js';
import type { ModelTrialQuery } from '@app/shared/modelTrial/modelTrial.schemas.js';

// THE ONLY WRITE PATH for the modelTrial table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(modelTrial);

function whereFrom(partial: Partial<ModelTrialRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const modelTrialRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<ModelTrialRow | undefined> {
    const rows = await db.select().from(modelTrial).where(and(eq(modelTrial.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<ModelTrialRow>): Promise<ModelTrialRow | undefined> {
    const rows = await db.select().from(modelTrial).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: ModelTrialQuery): Promise<{ items: ModelTrialRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(modelTrial[query.sortBy]) : desc(modelTrial[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${modelTrial.run}) like ${match}`, sql`lower(${modelTrial.suite}) like ${match}`, sql`lower(${modelTrial.caseName}) like ${match}`, sql`lower(${modelTrial.model}) like ${match}`, sql`lower(${modelTrial.expected}) like ${match}`, sql`lower(${modelTrial.got}) like ${match}`, sql`lower(${modelTrial.error}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(modelTrial).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(modelTrial).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<ModelTrialRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(modelTrial)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<ModelTrialRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<ModelTrialInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<ModelTrialRow> {
    assertActor(actor);
    const [row] = await db.insert(modelTrial).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<ModelTrialInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(modelTrial).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<ModelTrialInsert>, actor: Actor): Promise<ModelTrialRow | undefined> {
    assertActor(actor);
    await db.update(modelTrial).set({ ...patch, updatedBy: actor.id }).where(eq(modelTrial.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<ModelTrialRow>, patch: Partial<ModelTrialInsert>, actor: Actor): Promise<number> {
    const result = await db.update(modelTrial).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(modelTrial).where(eq(modelTrial.id, id));
    } catch (error) {
      throw referentialConflict(error, 'modelTrial', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<ModelTrialRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: modelTrial.id }).from(modelTrial).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
