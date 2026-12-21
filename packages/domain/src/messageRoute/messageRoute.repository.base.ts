// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { messageRoute, type MessageRouteRow, type MessageRouteInsert } from './messageRoute.table.js';
import type { MessageRouteQuery } from '@app/shared/messageRoute/messageRoute.schemas.js';

// THE ONLY WRITE PATH for the messageRoute table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(messageRoute);

function whereFrom(partial: Partial<MessageRouteRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const messageRouteRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<MessageRouteRow | undefined> {
    const rows = await db.select().from(messageRoute).where(and(eq(messageRoute.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<MessageRouteRow>): Promise<MessageRouteRow | undefined> {
    const rows = await db.select().from(messageRoute).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: MessageRouteQuery): Promise<{ items: MessageRouteRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(messageRoute[query.sortBy]) : desc(messageRoute[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${messageRoute.kind}) like ${match}`, sql`lower(${messageRoute.topic}) like ${match}`, sql`lower(${messageRoute.showIn}) like ${match}`, sql`lower(${messageRoute.wake}) like ${match}`, sql`lower(${messageRoute.status}) like ${match}`, sql`lower(${messageRoute.reason}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(messageRoute).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(messageRoute).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<MessageRouteRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(messageRoute)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<MessageRouteRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<MessageRouteInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<MessageRouteRow> {
    assertActor(actor);
    const [row] = await db.insert(messageRoute).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<MessageRouteInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(messageRoute).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<MessageRouteInsert>, actor: Actor): Promise<MessageRouteRow | undefined> {
    assertActor(actor);
    await db.update(messageRoute).set({ ...patch, updatedBy: actor.id }).where(eq(messageRoute.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<MessageRouteRow>, patch: Partial<MessageRouteInsert>, actor: Actor): Promise<number> {
    const result = await db.update(messageRoute).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(messageRoute).where(eq(messageRoute.id, id));
    } catch (error) {
      throw referentialConflict(error, 'messageRoute', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<MessageRouteRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: messageRoute.id }).from(messageRoute).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
