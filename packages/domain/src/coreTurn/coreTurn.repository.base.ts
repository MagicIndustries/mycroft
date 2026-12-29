// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { coreTurn, type CoreTurnRow, type CoreTurnInsert } from './coreTurn.table.js';
import type { CoreTurnQuery } from '@app/shared/coreTurn/coreTurn.schemas.js';

// THE ONLY WRITE PATH for the coreTurn table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(coreTurn);

function whereFrom(partial: Partial<CoreTurnRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const coreTurnRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<CoreTurnRow | undefined> {
    const rows = await db.select().from(coreTurn).where(and(eq(coreTurn.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<CoreTurnRow>): Promise<CoreTurnRow | undefined> {
    const rows = await db.select().from(coreTurn).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: CoreTurnQuery): Promise<{ items: CoreTurnRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(coreTurn[query.sortBy]) : desc(coreTurn[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${coreTurn.trigger}) like ${match}`, sql`lower(${coreTurn.action}) like ${match}`, sql`lower(${coreTurn.understood}) like ${match}`, sql`lower(${coreTurn.reply}) like ${match}`, sql`lower(${coreTurn.model}) like ${match}`, sql`lower(${coreTurn.skill}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(coreTurn).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(coreTurn).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<CoreTurnRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(coreTurn)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<CoreTurnRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<CoreTurnInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<CoreTurnRow> {
    assertActor(actor);
    const [row] = await db.insert(coreTurn).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<CoreTurnInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(coreTurn).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<CoreTurnInsert>, actor: Actor): Promise<CoreTurnRow | undefined> {
    assertActor(actor);
    await db.update(coreTurn).set({ ...patch, updatedBy: actor.id }).where(eq(coreTurn.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<CoreTurnRow>, patch: Partial<CoreTurnInsert>, actor: Actor): Promise<number> {
    const result = await db.update(coreTurn).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(coreTurn).where(eq(coreTurn.id, id));
    } catch (error) {
      throw referentialConflict(error, 'coreTurn', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<CoreTurnRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: coreTurn.id }).from(coreTurn).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
