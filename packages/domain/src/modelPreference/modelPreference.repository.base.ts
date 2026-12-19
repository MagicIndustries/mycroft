// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { modelPreference, type ModelPreferenceRow, type ModelPreferenceInsert } from './modelPreference.table.js';
import type { ModelPreferenceQuery } from '@app/shared/modelPreference/modelPreference.schemas.js';

// THE ONLY WRITE PATH for the modelPreference table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(modelPreference);

function whereFrom(partial: Partial<ModelPreferenceRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const modelPreferenceRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<ModelPreferenceRow | undefined> {
    const rows = await db.select().from(modelPreference).where(and(eq(modelPreference.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<ModelPreferenceRow>): Promise<ModelPreferenceRow | undefined> {
    const rows = await db.select().from(modelPreference).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: ModelPreferenceQuery): Promise<{ items: ModelPreferenceRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(modelPreference[query.sortBy]) : desc(modelPreference[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${modelPreference.purpose}) like ${match}`, sql`lower(${modelPreference.status}) like ${match}`, sql`lower(${modelPreference.source}) like ${match}`, sql`lower(${modelPreference.basis}) like ${match}`, sql`lower(${modelPreference.notes}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(modelPreference).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(modelPreference).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<ModelPreferenceRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(modelPreference)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<ModelPreferenceRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<ModelPreferenceInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<ModelPreferenceRow> {
    assertActor(actor);
    const [row] = await db.insert(modelPreference).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<ModelPreferenceInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(modelPreference).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<ModelPreferenceInsert>, actor: Actor): Promise<ModelPreferenceRow | undefined> {
    assertActor(actor);
    await db.update(modelPreference).set({ ...patch, updatedBy: actor.id }).where(eq(modelPreference.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<ModelPreferenceRow>, patch: Partial<ModelPreferenceInsert>, actor: Actor): Promise<number> {
    const result = await db.update(modelPreference).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(modelPreference).where(eq(modelPreference.id, id));
    } catch (error) {
      throw referentialConflict(error, 'modelPreference', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<ModelPreferenceRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: modelPreference.id }).from(modelPreference).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
