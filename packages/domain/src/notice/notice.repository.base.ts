// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { notice, type NoticeRow, type NoticeInsert } from './notice.table.js';
import type { NoticeQuery } from '@app/shared/notice/notice.schemas.js';

// THE ONLY WRITE PATH for the notice table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(notice);

function whereFrom(partial: Partial<NoticeRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const noticeRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<NoticeRow | undefined> {
    const rows = await db.select().from(notice).where(and(eq(notice.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<NoticeRow>): Promise<NoticeRow | undefined> {
    const rows = await db.select().from(notice).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: NoticeQuery): Promise<{ items: NoticeRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(notice[query.sortBy]) : desc(notice[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${notice.title}) like ${match}`, sql`lower(${notice.body}) like ${match}`, sql`lower(${notice.kind}) like ${match}`, sql`lower(${notice.status}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(notice).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(notice).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<NoticeRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(notice)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<NoticeRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<NoticeInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<NoticeRow> {
    assertActor(actor);
    const [row] = await db.insert(notice).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<NoticeInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(notice).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<NoticeInsert>, actor: Actor): Promise<NoticeRow | undefined> {
    assertActor(actor);
    await db.update(notice).set({ ...patch, updatedBy: actor.id }).where(eq(notice.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<NoticeRow>, patch: Partial<NoticeInsert>, actor: Actor): Promise<number> {
    const result = await db.update(notice).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(notice).where(eq(notice.id, id));
    } catch (error) {
      throw referentialConflict(error, 'notice', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<NoticeRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: notice.id }).from(notice).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
