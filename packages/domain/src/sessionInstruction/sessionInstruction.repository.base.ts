// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { sessionInstruction, type SessionInstructionRow, type SessionInstructionInsert } from './sessionInstruction.table.js';
import type { SessionInstructionQuery } from '@app/shared/sessionInstruction/sessionInstruction.schemas.js';

// THE ONLY WRITE PATH for the sessionInstruction table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(sessionInstruction);

function whereFrom(partial: Partial<SessionInstructionRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const sessionInstructionRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<SessionInstructionRow | undefined> {
    const rows = await db.select().from(sessionInstruction).where(and(eq(sessionInstruction.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<SessionInstructionRow>): Promise<SessionInstructionRow | undefined> {
    const rows = await db.select().from(sessionInstruction).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: SessionInstructionQuery): Promise<{ items: SessionInstructionRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(sessionInstruction[query.sortBy]) : desc(sessionInstruction[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${sessionInstruction.how}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(sessionInstruction).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(sessionInstruction).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<SessionInstructionRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(sessionInstruction)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<SessionInstructionRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<SessionInstructionInsert, 'createdBy'>, actor: Actor): Promise<SessionInstructionRow> {
    assertActor(actor);
    const [row] = await db.insert(sessionInstruction).values({ ...data, createdBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<SessionInstructionInsert, 'createdBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(sessionInstruction).values(rows.map((row) => ({ ...row, createdBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<SessionInstructionInsert>, actor: Actor): Promise<SessionInstructionRow | undefined> {
    assertActor(actor);
    await db.update(sessionInstruction).set({ ...patch }).where(eq(sessionInstruction.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<SessionInstructionRow>, patch: Partial<SessionInstructionInsert>, _actor: Actor): Promise<number> {
    const result = await db.update(sessionInstruction).set({ ...patch }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(sessionInstruction).where(eq(sessionInstruction.id, id));
    } catch (error) {
      throw referentialConflict(error, 'sessionInstruction', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<SessionInstructionRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: sessionInstruction.id }).from(sessionInstruction).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
