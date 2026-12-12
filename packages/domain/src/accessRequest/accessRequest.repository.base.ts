// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { accessRequest, type AccessRequestRow, type AccessRequestInsert } from './accessRequest.table.js';
import type { AccessRequestQuery } from '@app/shared/accessRequest/accessRequest.schemas.js';

// THE ONLY WRITE PATH for the accessRequest table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(accessRequest);

function whereFrom(partial: Partial<AccessRequestRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const accessRequestRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<AccessRequestRow | undefined> {
    const rows = await db.select().from(accessRequest).where(and(eq(accessRequest.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<AccessRequestRow>): Promise<AccessRequestRow | undefined> {
    const rows = await db.select().from(accessRequest).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: AccessRequestQuery): Promise<{ items: AccessRequestRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(accessRequest[query.sortBy]) : desc(accessRequest[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${accessRequest.reason}) like ${match}`, sql`lower(${accessRequest.status}) like ${match}`, sql`lower(${accessRequest.message}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(accessRequest).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(accessRequest).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<AccessRequestRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(accessRequest)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<AccessRequestRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<AccessRequestInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<AccessRequestRow> {
    assertActor(actor);
    const [row] = await db.insert(accessRequest).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<AccessRequestInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(accessRequest).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<AccessRequestInsert>, actor: Actor): Promise<AccessRequestRow | undefined> {
    assertActor(actor);
    await db.update(accessRequest).set({ ...patch, updatedBy: actor.id }).where(eq(accessRequest.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<AccessRequestRow>, patch: Partial<AccessRequestInsert>, actor: Actor): Promise<number> {
    const result = await db.update(accessRequest).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(accessRequest).where(eq(accessRequest.id, id));
    } catch (error) {
      throw referentialConflict(error, 'accessRequest', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<AccessRequestRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: accessRequest.id }).from(accessRequest).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
