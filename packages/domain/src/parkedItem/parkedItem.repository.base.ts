// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { parkedItem, type ParkedItemRow, type ParkedItemInsert } from './parkedItem.table.js';
import type { ParkedItemQuery } from '@app/shared/parkedItem/parkedItem.schemas.js';

// THE ONLY WRITE PATH for the parkedItem table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(parkedItem);

function whereFrom(partial: Partial<ParkedItemRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const parkedItemRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<ParkedItemRow | undefined> {
    const rows = await db.select().from(parkedItem).where(and(eq(parkedItem.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<ParkedItemRow>): Promise<ParkedItemRow | undefined> {
    const rows = await db.select().from(parkedItem).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: ParkedItemQuery): Promise<{ items: ParkedItemRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(parkedItem[query.sortBy]) : desc(parkedItem[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${parkedItem.note}) like ${match}`, sql`lower(${parkedItem.trigger}) like ${match}`, sql`lower(${parkedItem.status}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(parkedItem).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(parkedItem).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<ParkedItemRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(parkedItem)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<ParkedItemRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<ParkedItemInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<ParkedItemRow> {
    assertActor(actor);
    const [row] = await db.insert(parkedItem).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<ParkedItemInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(parkedItem).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<ParkedItemInsert>, actor: Actor): Promise<ParkedItemRow | undefined> {
    assertActor(actor);
    await db.update(parkedItem).set({ ...patch, updatedBy: actor.id }).where(eq(parkedItem.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<ParkedItemRow>, patch: Partial<ParkedItemInsert>, actor: Actor): Promise<number> {
    const result = await db.update(parkedItem).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(parkedItem).where(eq(parkedItem.id, id));
    } catch (error) {
      throw referentialConflict(error, 'parkedItem', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<ParkedItemRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: parkedItem.id }).from(parkedItem).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
