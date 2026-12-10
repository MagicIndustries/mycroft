// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { sessionEvent, type SessionEventRow, type SessionEventInsert } from './sessionEvent.table.js';
import type { SessionEventQuery } from '@app/shared/sessionEvent/sessionEvent.schemas.js';

// THE ONLY WRITE PATH for the sessionEvent table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(sessionEvent);

function whereFrom(partial: Partial<SessionEventRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const sessionEventRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<SessionEventRow | undefined> {
    const rows = await db.select().from(sessionEvent).where(and(eq(sessionEvent.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<SessionEventRow>): Promise<SessionEventRow | undefined> {
    const rows = await db.select().from(sessionEvent).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: SessionEventQuery): Promise<{ items: SessionEventRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(sessionEvent[query.sortBy]) : desc(sessionEvent[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${sessionEvent.type}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(sessionEvent).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(sessionEvent).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<SessionEventRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(sessionEvent)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<SessionEventRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<SessionEventInsert, 'createdBy'>, actor: Actor): Promise<SessionEventRow> {
    assertActor(actor);
    const [row] = await db.insert(sessionEvent).values({ ...data, createdBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<SessionEventInsert, 'createdBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(sessionEvent).values(rows.map((row) => ({ ...row, createdBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<SessionEventInsert>, actor: Actor): Promise<SessionEventRow | undefined> {
    assertActor(actor);
    await db.update(sessionEvent).set({ ...patch }).where(eq(sessionEvent.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<SessionEventRow>, patch: Partial<SessionEventInsert>, _actor: Actor): Promise<number> {
    const result = await db.update(sessionEvent).set({ ...patch }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(sessionEvent).where(eq(sessionEvent.id, id));
    } catch (error) {
      throw referentialConflict(error, 'sessionEvent', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<SessionEventRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: sessionEvent.id }).from(sessionEvent).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
