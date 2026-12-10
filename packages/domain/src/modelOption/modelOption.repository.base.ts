// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { modelOption, type ModelOptionRow, type ModelOptionInsert } from './modelOption.table.js';
import type { ModelOptionQuery } from '@app/shared/modelOption/modelOption.schemas.js';

// THE ONLY WRITE PATH for the modelOption table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(modelOption);

function whereFrom(partial: Partial<ModelOptionRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const modelOptionRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<ModelOptionRow | undefined> {
    const rows = await db.select().from(modelOption).where(and(eq(modelOption.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<ModelOptionRow>): Promise<ModelOptionRow | undefined> {
    const rows = await db.select().from(modelOption).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: ModelOptionQuery): Promise<{ items: ModelOptionRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(modelOption[query.sortBy]) : desc(modelOption[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${modelOption.name}) like ${match}`, sql`lower(${modelOption.runtime}) like ${match}`, sql`lower(${modelOption.modelRef}) like ${match}`, sql`lower(${modelOption.guidance}) like ${match}`, sql`lower(${modelOption.endpoint}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(modelOption).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(modelOption).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<ModelOptionRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(modelOption)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<ModelOptionRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<ModelOptionInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<ModelOptionRow> {
    assertActor(actor);
    const [row] = await db.insert(modelOption).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<ModelOptionInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(modelOption).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<ModelOptionInsert>, actor: Actor): Promise<ModelOptionRow | undefined> {
    assertActor(actor);
    await db.update(modelOption).set({ ...patch, updatedBy: actor.id }).where(eq(modelOption.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<ModelOptionRow>, patch: Partial<ModelOptionInsert>, actor: Actor): Promise<number> {
    const result = await db.update(modelOption).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(modelOption).where(eq(modelOption.id, id));
    } catch (error) {
      throw referentialConflict(error, 'modelOption', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<ModelOptionRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: modelOption.id }).from(modelOption).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
