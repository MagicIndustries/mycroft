// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { busMessage, type BusMessageRow, type BusMessageInsert } from './busMessage.table.js';
import type { BusMessageQuery } from '@app/shared/busMessage/busMessage.schemas.js';

// THE ONLY WRITE PATH for the busMessage table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(busMessage);

function whereFrom(partial: Partial<BusMessageRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const busMessageRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<BusMessageRow | undefined> {
    const rows = await db.select().from(busMessage).where(and(eq(busMessage.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<BusMessageRow>): Promise<BusMessageRow | undefined> {
    const rows = await db.select().from(busMessage).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: BusMessageQuery): Promise<{ items: BusMessageRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(busMessage[query.sortBy]) : desc(busMessage[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${busMessage.kind}) like ${match}`, sql`lower(${busMessage.body}) like ${match}`, sql`lower(${busMessage.status}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(busMessage).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(busMessage).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<BusMessageRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(busMessage)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<BusMessageRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<BusMessageInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<BusMessageRow> {
    assertActor(actor);
    const [row] = await db.insert(busMessage).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<BusMessageInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(busMessage).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<BusMessageInsert>, actor: Actor): Promise<BusMessageRow | undefined> {
    assertActor(actor);
    await db.update(busMessage).set({ ...patch, updatedBy: actor.id }).where(eq(busMessage.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<BusMessageRow>, patch: Partial<BusMessageInsert>, actor: Actor): Promise<number> {
    const result = await db.update(busMessage).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(busMessage).where(eq(busMessage.id, id));
    } catch (error) {
      throw referentialConflict(error, 'busMessage', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<BusMessageRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: busMessage.id }).from(busMessage).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
