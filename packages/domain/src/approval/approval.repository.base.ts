// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { approval, type ApprovalRow, type ApprovalInsert } from './approval.table.js';
import type { ApprovalQuery } from '@app/shared/approval/approval.schemas.js';

// THE ONLY WRITE PATH for the approval table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(approval);

function whereFrom(partial: Partial<ApprovalRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const approvalRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<ApprovalRow | undefined> {
    const rows = await db.select().from(approval).where(and(eq(approval.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<ApprovalRow>): Promise<ApprovalRow | undefined> {
    const rows = await db.select().from(approval).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: ApprovalQuery): Promise<{ items: ApprovalRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(approval[query.sortBy]) : desc(approval[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${approval.tool}) like ${match}`, sql`lower(${approval.summary}) like ${match}`, sql`lower(${approval.status}) like ${match}`, sql`lower(${approval.message}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(approval).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(approval).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<ApprovalRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(approval)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<ApprovalRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<ApprovalInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<ApprovalRow> {
    assertActor(actor);
    const [row] = await db.insert(approval).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<ApprovalInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(approval).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<ApprovalInsert>, actor: Actor): Promise<ApprovalRow | undefined> {
    assertActor(actor);
    await db.update(approval).set({ ...patch, updatedBy: actor.id }).where(eq(approval.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<ApprovalRow>, patch: Partial<ApprovalInsert>, actor: Actor): Promise<number> {
    const result = await db.update(approval).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(approval).where(eq(approval.id, id));
    } catch (error) {
      throw referentialConflict(error, 'approval', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<ApprovalRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: approval.id }).from(approval).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
