// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { sessionReplacement, type SessionReplacementRow, type SessionReplacementInsert } from './sessionReplacement.table.js';
import type { SessionReplacementQuery } from '@app/shared/sessionReplacement/sessionReplacement.schemas.js';

// THE ONLY WRITE PATH for the sessionReplacement table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(sessionReplacement);

function whereFrom(partial: Partial<SessionReplacementRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const sessionReplacementRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<SessionReplacementRow | undefined> {
    const rows = await db.select().from(sessionReplacement).where(and(eq(sessionReplacement.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<SessionReplacementRow>): Promise<SessionReplacementRow | undefined> {
    const rows = await db.select().from(sessionReplacement).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: SessionReplacementQuery): Promise<{ items: SessionReplacementRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(sessionReplacement[query.sortBy]) : desc(sessionReplacement[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${sessionReplacement.limitName}) like ${match}`, sql`lower(${sessionReplacement.outcome}) like ${match}`, sql`lower(${sessionReplacement.detail}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(sessionReplacement).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(sessionReplacement).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<SessionReplacementRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(sessionReplacement)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<SessionReplacementRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<SessionReplacementInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<SessionReplacementRow> {
    assertActor(actor);
    const [row] = await db.insert(sessionReplacement).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<SessionReplacementInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(sessionReplacement).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<SessionReplacementInsert>, actor: Actor): Promise<SessionReplacementRow | undefined> {
    assertActor(actor);
    await db.update(sessionReplacement).set({ ...patch, updatedBy: actor.id }).where(eq(sessionReplacement.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<SessionReplacementRow>, patch: Partial<SessionReplacementInsert>, actor: Actor): Promise<number> {
    const result = await db.update(sessionReplacement).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(sessionReplacement).where(eq(sessionReplacement.id, id));
    } catch (error) {
      throw referentialConflict(error, 'sessionReplacement', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<SessionReplacementRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: sessionReplacement.id }).from(sessionReplacement).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
