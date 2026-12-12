// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { service, type ServiceRow, type ServiceInsert } from './service.table.js';
import type { ServiceQuery } from '@app/shared/service/service.schemas.js';

// THE ONLY WRITE PATH for the service table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(service);

function whereFrom(partial: Partial<ServiceRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const serviceRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<ServiceRow | undefined> {
    const rows = await db.select().from(service).where(and(eq(service.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<ServiceRow>): Promise<ServiceRow | undefined> {
    const rows = await db.select().from(service).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: ServiceQuery): Promise<{ items: ServiceRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(service[query.sortBy]) : desc(service[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${service.name}) like ${match}`, sql`lower(${service.title}) like ${match}`, sql`lower(${service.url}) like ${match}`, sql`lower(${service.notes}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(service).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(service).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<ServiceRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(service)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<ServiceRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<ServiceInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<ServiceRow> {
    assertActor(actor);
    const [row] = await db.insert(service).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<ServiceInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(service).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<ServiceInsert>, actor: Actor): Promise<ServiceRow | undefined> {
    assertActor(actor);
    await db.update(service).set({ ...patch, updatedBy: actor.id }).where(eq(service.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<ServiceRow>, patch: Partial<ServiceInsert>, actor: Actor): Promise<number> {
    const result = await db.update(service).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(service).where(eq(service.id, id));
    } catch (error) {
      throw referentialConflict(error, 'service', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<ServiceRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: service.id }).from(service).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
