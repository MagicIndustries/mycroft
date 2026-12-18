// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { riskRule, type RiskRuleRow, type RiskRuleInsert } from './riskRule.table.js';
import type { RiskRuleQuery } from '@app/shared/riskRule/riskRule.schemas.js';

// THE ONLY WRITE PATH for the riskRule table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(riskRule);

function whereFrom(partial: Partial<RiskRuleRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const riskRuleRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<RiskRuleRow | undefined> {
    const rows = await db.select().from(riskRule).where(and(eq(riskRule.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<RiskRuleRow>): Promise<RiskRuleRow | undefined> {
    const rows = await db.select().from(riskRule).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: RiskRuleQuery): Promise<{ items: RiskRuleRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(riskRule[query.sortBy]) : desc(riskRule[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${riskRule.name}) like ${match}`, sql`lower(${riskRule.category}) like ${match}`, sql`lower(${riskRule.tool}) like ${match}`, sql`lower(${riskRule.pattern}) like ${match}`, sql`lower(${riskRule.check}) like ${match}`, sql`lower(${riskRule.testCommand}) like ${match}`, sql`lower(${riskRule.status}) like ${match}`, sql`lower(${riskRule.source}) like ${match}`, sql`lower(${riskRule.reason}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(riskRule).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(riskRule).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<RiskRuleRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(riskRule)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<RiskRuleRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<RiskRuleInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<RiskRuleRow> {
    assertActor(actor);
    const [row] = await db.insert(riskRule).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<RiskRuleInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(riskRule).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<RiskRuleInsert>, actor: Actor): Promise<RiskRuleRow | undefined> {
    assertActor(actor);
    await db.update(riskRule).set({ ...patch, updatedBy: actor.id }).where(eq(riskRule.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<RiskRuleRow>, patch: Partial<RiskRuleInsert>, actor: Actor): Promise<number> {
    const result = await db.update(riskRule).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(riskRule).where(eq(riskRule.id, id));
    } catch (error) {
      throw referentialConflict(error, 'riskRule', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<RiskRuleRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: riskRule.id }).from(riskRule).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
