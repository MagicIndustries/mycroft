// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { delivery, type DeliveryRow, type DeliveryInsert } from './delivery.table.js';
import type { DeliveryQuery } from '@app/shared/delivery/delivery.schemas.js';

// THE ONLY WRITE PATH for the delivery table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(delivery);

function whereFrom(partial: Partial<DeliveryRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const deliveryRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<DeliveryRow | undefined> {
    const rows = await db.select().from(delivery).where(and(eq(delivery.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<DeliveryRow>): Promise<DeliveryRow | undefined> {
    const rows = await db.select().from(delivery).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: DeliveryQuery): Promise<{ items: DeliveryRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(delivery[query.sortBy]) : desc(delivery[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${delivery.repo}) like ${match}`, sql`lower(${delivery.tree}) like ${match}`, sql`lower(${delivery.branch}) like ${match}`, sql`lower(${delivery.stage}) like ${match}`, sql`lower(${delivery.headSha}) like ${match}`, sql`lower(${delivery.prUrl}) like ${match}`, sql`lower(${delivery.checks}) like ${match}`, sql`lower(${delivery.reviewSha}) like ${match}`, sql`lower(${delivery.review}) like ${match}`, sql`lower(${delivery.reason}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(delivery).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(delivery).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<DeliveryRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(delivery)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<DeliveryRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<DeliveryInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<DeliveryRow> {
    assertActor(actor);
    const [row] = await db.insert(delivery).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<DeliveryInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(delivery).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<DeliveryInsert>, actor: Actor): Promise<DeliveryRow | undefined> {
    assertActor(actor);
    await db.update(delivery).set({ ...patch, updatedBy: actor.id }).where(eq(delivery.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<DeliveryRow>, patch: Partial<DeliveryInsert>, actor: Actor): Promise<number> {
    const result = await db.update(delivery).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(delivery).where(eq(delivery.id, id));
    } catch (error) {
      throw referentialConflict(error, 'delivery', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<DeliveryRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: delivery.id }).from(delivery).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
