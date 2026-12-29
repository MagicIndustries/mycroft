// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { resultPacket, type ResultPacketRow, type ResultPacketInsert } from './resultPacket.table.js';
import type { ResultPacketQuery } from '@app/shared/resultPacket/resultPacket.schemas.js';

// THE ONLY WRITE PATH for the resultPacket table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(resultPacket);

function whereFrom(partial: Partial<ResultPacketRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const resultPacketRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<ResultPacketRow | undefined> {
    const rows = await db.select().from(resultPacket).where(and(eq(resultPacket.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<ResultPacketRow>): Promise<ResultPacketRow | undefined> {
    const rows = await db.select().from(resultPacket).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: ResultPacketQuery): Promise<{ items: ResultPacketRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(resultPacket[query.sortBy]) : desc(resultPacket[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${resultPacket.kind}) like ${match}`, sql`lower(${resultPacket.source}) like ${match}`, sql`lower(${resultPacket.summary}) like ${match}`, sql`lower(${resultPacket.body}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(resultPacket).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(resultPacket).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<ResultPacketRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(resultPacket)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<ResultPacketRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<ResultPacketInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<ResultPacketRow> {
    assertActor(actor);
    const [row] = await db.insert(resultPacket).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<ResultPacketInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(resultPacket).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<ResultPacketInsert>, actor: Actor): Promise<ResultPacketRow | undefined> {
    assertActor(actor);
    await db.update(resultPacket).set({ ...patch, updatedBy: actor.id }).where(eq(resultPacket.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<ResultPacketRow>, patch: Partial<ResultPacketInsert>, actor: Actor): Promise<number> {
    const result = await db.update(resultPacket).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(resultPacket).where(eq(resultPacket.id, id));
    } catch (error) {
      throw referentialConflict(error, 'resultPacket', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<ResultPacketRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: resultPacket.id }).from(resultPacket).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
