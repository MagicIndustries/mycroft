// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { mergeConflict, type MergeConflictRow, type MergeConflictInsert } from './mergeConflict.table.js';
import type { MergeConflictQuery } from '@app/shared/mergeConflict/mergeConflict.schemas.js';

// THE ONLY WRITE PATH for the mergeConflict table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(mergeConflict);

function whereFrom(partial: Partial<MergeConflictRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const mergeConflictRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<MergeConflictRow | undefined> {
    const rows = await db.select().from(mergeConflict).where(and(eq(mergeConflict.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<MergeConflictRow>): Promise<MergeConflictRow | undefined> {
    const rows = await db.select().from(mergeConflict).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: MergeConflictQuery): Promise<{ items: MergeConflictRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(mergeConflict[query.sortBy]) : desc(mergeConflict[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${mergeConflict.against}) like ${match}`, sql`lower(${mergeConflict.branch}) like ${match}`, sql`lower(${mergeConflict.files}) like ${match}`, sql`lower(${mergeConflict.oursSha}) like ${match}`, sql`lower(${mergeConflict.theirsSha}) like ${match}`, sql`lower(${mergeConflict.state}) like ${match}`, sql`lower(${mergeConflict.note}) like ${match}`, sql`lower(${mergeConflict.resolutionSha}) like ${match}`, sql`lower(${mergeConflict.kept}) like ${match}`, sql`lower(${mergeConflict.whatKept}) like ${match}`, sql`lower(${mergeConflict.reasoning}) like ${match}`, sql`lower(${mergeConflict.asked}) like ${match}`, sql`lower(${mergeConflict.ruling}) like ${match}`, sql`lower(${mergeConflict.rulingReason}) like ${match}`, sql`lower(${mergeConflict.ruledBy}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(mergeConflict).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(mergeConflict).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<MergeConflictRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(mergeConflict)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<MergeConflictRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<MergeConflictInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<MergeConflictRow> {
    assertActor(actor);
    const [row] = await db.insert(mergeConflict).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<MergeConflictInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(mergeConflict).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<MergeConflictInsert>, actor: Actor): Promise<MergeConflictRow | undefined> {
    assertActor(actor);
    await db.update(mergeConflict).set({ ...patch, updatedBy: actor.id }).where(eq(mergeConflict.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<MergeConflictRow>, patch: Partial<MergeConflictInsert>, actor: Actor): Promise<number> {
    const result = await db.update(mergeConflict).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(mergeConflict).where(eq(mergeConflict.id, id));
    } catch (error) {
      throw referentialConflict(error, 'mergeConflict', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<MergeConflictRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: mergeConflict.id }).from(mergeConflict).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
