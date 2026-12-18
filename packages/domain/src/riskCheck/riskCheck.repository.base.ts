// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { riskCheck, type RiskCheckRow, type RiskCheckInsert } from './riskCheck.table.js';
import type { RiskCheckQuery } from '@app/shared/riskCheck/riskCheck.schemas.js';

// THE ONLY WRITE PATH for the riskCheck table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(riskCheck);

function whereFrom(partial: Partial<RiskCheckRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const riskCheckRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<RiskCheckRow | undefined> {
    const rows = await db.select().from(riskCheck).where(and(eq(riskCheck.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<RiskCheckRow>): Promise<RiskCheckRow | undefined> {
    const rows = await db.select().from(riskCheck).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: RiskCheckQuery): Promise<{ items: RiskCheckRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(riskCheck[query.sortBy]) : desc(riskCheck[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${riskCheck.tool}) like ${match}`, sql`lower(${riskCheck.action}) like ${match}`, sql`lower(${riskCheck.check}) like ${match}`, sql`lower(${riskCheck.verdict}) like ${match}`, sql`lower(${riskCheck.decidedBy}) like ${match}`, sql`lower(${riskCheck.note}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(riskCheck).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(riskCheck).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<RiskCheckRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(riskCheck)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<RiskCheckRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<RiskCheckInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<RiskCheckRow> {
    assertActor(actor);
    const [row] = await db.insert(riskCheck).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<RiskCheckInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(riskCheck).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<RiskCheckInsert>, actor: Actor): Promise<RiskCheckRow | undefined> {
    assertActor(actor);
    await db.update(riskCheck).set({ ...patch, updatedBy: actor.id }).where(eq(riskCheck.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<RiskCheckRow>, patch: Partial<RiskCheckInsert>, actor: Actor): Promise<number> {
    const result = await db.update(riskCheck).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(riskCheck).where(eq(riskCheck.id, id));
    } catch (error) {
      throw referentialConflict(error, 'riskCheck', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<RiskCheckRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: riskCheck.id }).from(riskCheck).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
