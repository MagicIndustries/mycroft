// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { briefAmendment, type BriefAmendmentRow, type BriefAmendmentInsert } from './briefAmendment.table.js';
import type { BriefAmendmentQuery } from '@app/shared/briefAmendment/briefAmendment.schemas.js';

// THE ONLY WRITE PATH for the briefAmendment table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(briefAmendment);

function whereFrom(partial: Partial<BriefAmendmentRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const briefAmendmentRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<BriefAmendmentRow | undefined> {
    const rows = await db.select().from(briefAmendment).where(and(eq(briefAmendment.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<BriefAmendmentRow>): Promise<BriefAmendmentRow | undefined> {
    const rows = await db.select().from(briefAmendment).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: BriefAmendmentQuery): Promise<{ items: BriefAmendmentRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(briefAmendment[query.sortBy]) : desc(briefAmendment[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${briefAmendment.text}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(briefAmendment).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(briefAmendment).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<BriefAmendmentRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(briefAmendment)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<BriefAmendmentRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<BriefAmendmentInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<BriefAmendmentRow> {
    assertActor(actor);
    const [row] = await db.insert(briefAmendment).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<BriefAmendmentInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(briefAmendment).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<BriefAmendmentInsert>, actor: Actor): Promise<BriefAmendmentRow | undefined> {
    assertActor(actor);
    await db.update(briefAmendment).set({ ...patch, updatedBy: actor.id }).where(eq(briefAmendment.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<BriefAmendmentRow>, patch: Partial<BriefAmendmentInsert>, actor: Actor): Promise<number> {
    const result = await db.update(briefAmendment).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(briefAmendment).where(eq(briefAmendment.id, id));
    } catch (error) {
      throw referentialConflict(error, 'briefAmendment', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<BriefAmendmentRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: briefAmendment.id }).from(briefAmendment).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
