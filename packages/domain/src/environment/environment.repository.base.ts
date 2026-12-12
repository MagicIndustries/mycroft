// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { environment, type EnvironmentRow, type EnvironmentInsert } from './environment.table.js';
import type { EnvironmentQuery } from '@app/shared/environment/environment.schemas.js';

// THE ONLY WRITE PATH for the environment table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(environment);

function whereFrom(partial: Partial<EnvironmentRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const environmentRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<EnvironmentRow | undefined> {
    const rows = await db.select().from(environment).where(and(eq(environment.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<EnvironmentRow>): Promise<EnvironmentRow | undefined> {
    const rows = await db.select().from(environment).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: EnvironmentQuery): Promise<{ items: EnvironmentRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(environment[query.sortBy]) : desc(environment[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${environment.name}) like ${match}`, sql`lower(${environment.notes}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(environment).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(environment).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<EnvironmentRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(environment)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<EnvironmentRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<EnvironmentInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<EnvironmentRow> {
    assertActor(actor);
    const [row] = await db.insert(environment).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<EnvironmentInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(environment).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<EnvironmentInsert>, actor: Actor): Promise<EnvironmentRow | undefined> {
    assertActor(actor);
    await db.update(environment).set({ ...patch, updatedBy: actor.id }).where(eq(environment.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<EnvironmentRow>, patch: Partial<EnvironmentInsert>, actor: Actor): Promise<number> {
    const result = await db.update(environment).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(environment).where(eq(environment.id, id));
    } catch (error) {
      throw referentialConflict(error, 'environment', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<EnvironmentRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: environment.id }).from(environment).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
