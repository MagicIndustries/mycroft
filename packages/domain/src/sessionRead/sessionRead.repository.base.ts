// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { sessionRead, type SessionReadRow, type SessionReadInsert } from './sessionRead.table.js';
import type { SessionReadQuery } from '@app/shared/sessionRead/sessionRead.schemas.js';

// THE ONLY WRITE PATH for the sessionRead table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(sessionRead);

function whereFrom(partial: Partial<SessionReadRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const sessionReadRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<SessionReadRow | undefined> {
    const rows = await db.select().from(sessionRead).where(and(eq(sessionRead.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<SessionReadRow>): Promise<SessionReadRow | undefined> {
    const rows = await db.select().from(sessionRead).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: SessionReadQuery): Promise<{ items: SessionReadRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(sessionRead[query.sortBy]) : desc(sessionRead[query.sortBy]);
    const search = undefined; void query.q;
    const listWhere = and(undefined, search);
    const items = await db.select().from(sessionRead).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(sessionRead).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<SessionReadRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(sessionRead)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<SessionReadRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<SessionReadInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<SessionReadRow> {
    assertActor(actor);
    const [row] = await db.insert(sessionRead).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<SessionReadInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(sessionRead).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<SessionReadInsert>, actor: Actor): Promise<SessionReadRow | undefined> {
    assertActor(actor);
    await db.update(sessionRead).set({ ...patch, updatedBy: actor.id }).where(eq(sessionRead.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<SessionReadRow>, patch: Partial<SessionReadInsert>, actor: Actor): Promise<number> {
    const result = await db.update(sessionRead).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(sessionRead).where(eq(sessionRead.id, id));
    } catch (error) {
      throw referentialConflict(error, 'sessionRead', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<SessionReadRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: sessionRead.id }).from(sessionRead).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
