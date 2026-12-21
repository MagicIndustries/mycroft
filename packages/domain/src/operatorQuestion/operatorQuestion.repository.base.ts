// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { operatorQuestion, type OperatorQuestionRow, type OperatorQuestionInsert } from './operatorQuestion.table.js';
import type { OperatorQuestionQuery } from '@app/shared/operatorQuestion/operatorQuestion.schemas.js';

// THE ONLY WRITE PATH for the operatorQuestion table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(operatorQuestion);

function whereFrom(partial: Partial<OperatorQuestionRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const operatorQuestionRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<OperatorQuestionRow | undefined> {
    const rows = await db.select().from(operatorQuestion).where(and(eq(operatorQuestion.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<OperatorQuestionRow>): Promise<OperatorQuestionRow | undefined> {
    const rows = await db.select().from(operatorQuestion).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: OperatorQuestionQuery): Promise<{ items: OperatorQuestionRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(operatorQuestion[query.sortBy]) : desc(operatorQuestion[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${operatorQuestion.question}) like ${match}`, sql`lower(${operatorQuestion.recommended}) like ${match}`, sql`lower(${operatorQuestion.status}) like ${match}`, sql`lower(${operatorQuestion.answer}) like ${match}`, sql`lower(${operatorQuestion.outcome}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(operatorQuestion).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(operatorQuestion).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<OperatorQuestionRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(operatorQuestion)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<OperatorQuestionRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<OperatorQuestionInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<OperatorQuestionRow> {
    assertActor(actor);
    const [row] = await db.insert(operatorQuestion).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<OperatorQuestionInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(operatorQuestion).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<OperatorQuestionInsert>, actor: Actor): Promise<OperatorQuestionRow | undefined> {
    assertActor(actor);
    await db.update(operatorQuestion).set({ ...patch, updatedBy: actor.id }).where(eq(operatorQuestion.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<OperatorQuestionRow>, patch: Partial<OperatorQuestionInsert>, actor: Actor): Promise<number> {
    const result = await db.update(operatorQuestion).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(operatorQuestion).where(eq(operatorQuestion.id, id));
    } catch (error) {
      throw referentialConflict(error, 'operatorQuestion', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<OperatorQuestionRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: operatorQuestion.id }).from(operatorQuestion).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
