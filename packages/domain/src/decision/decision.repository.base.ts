// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { decision, type DecisionRow, type DecisionInsert } from './decision.table.js';
import type { DecisionQuery } from '@app/shared/decision/decision.schemas.js';

// THE ONLY WRITE PATH for the decision table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(decision);

function whereFrom(partial: Partial<DecisionRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const decisionRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<DecisionRow | undefined> {
    const rows = await db.select().from(decision).where(and(eq(decision.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<DecisionRow>): Promise<DecisionRow | undefined> {
    const rows = await db.select().from(decision).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: DecisionQuery): Promise<{ items: DecisionRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(decision[query.sortBy]) : desc(decision[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${decision.title}) like ${match}`, sql`lower(${decision.kind}) like ${match}`, sql`lower(${decision.context}) like ${match}`, sql`lower(${decision.decision}) like ${match}`, sql`lower(${decision.consequences}) like ${match}`, sql`lower(${decision.source}) like ${match}`, sql`lower(${decision.review}) like ${match}`, sql`lower(${decision.reviewNote}) like ${match}`, sql`lower(${decision.scope}) like ${match}`, sql`lower(${decision.scopeAsked}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(decision).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(decision).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<DecisionRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(decision)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<DecisionRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<DecisionInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<DecisionRow> {
    assertActor(actor);
    const [row] = await db.insert(decision).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<DecisionInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(decision).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<DecisionInsert>, actor: Actor): Promise<DecisionRow | undefined> {
    assertActor(actor);
    await db.update(decision).set({ ...patch, updatedBy: actor.id }).where(eq(decision.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<DecisionRow>, patch: Partial<DecisionInsert>, actor: Actor): Promise<number> {
    const result = await db.update(decision).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(decision).where(eq(decision.id, id));
    } catch (error) {
      throw referentialConflict(error, 'decision', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<DecisionRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: decision.id }).from(decision).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
