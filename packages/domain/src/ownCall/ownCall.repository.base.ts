// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { ownCall, type OwnCallRow, type OwnCallInsert } from './ownCall.table.js';
import type { OwnCallQuery } from '@app/shared/ownCall/ownCall.schemas.js';

// THE ONLY WRITE PATH for the ownCall table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(ownCall);

function whereFrom(partial: Partial<OwnCallRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const ownCallRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<OwnCallRow | undefined> {
    const rows = await db.select().from(ownCall).where(and(eq(ownCall.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<OwnCallRow>): Promise<OwnCallRow | undefined> {
    const rows = await db.select().from(ownCall).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: OwnCallQuery): Promise<{ items: OwnCallRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(ownCall[query.sortBy]) : desc(ownCall[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${ownCall.job}) like ${match}`, sql`lower(${ownCall.model}) like ${match}`, sql`lower(${ownCall.error}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(ownCall).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(ownCall).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<OwnCallRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(ownCall)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<OwnCallRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<OwnCallInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<OwnCallRow> {
    assertActor(actor);
    const [row] = await db.insert(ownCall).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<OwnCallInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(ownCall).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<OwnCallInsert>, actor: Actor): Promise<OwnCallRow | undefined> {
    assertActor(actor);
    await db.update(ownCall).set({ ...patch, updatedBy: actor.id }).where(eq(ownCall.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<OwnCallRow>, patch: Partial<OwnCallInsert>, actor: Actor): Promise<number> {
    const result = await db.update(ownCall).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(ownCall).where(eq(ownCall.id, id));
    } catch (error) {
      throw referentialConflict(error, 'ownCall', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<OwnCallRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: ownCall.id }).from(ownCall).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
