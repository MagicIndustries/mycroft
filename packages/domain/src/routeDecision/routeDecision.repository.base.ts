// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { routeDecision, type RouteDecisionRow, type RouteDecisionInsert } from './routeDecision.table.js';
import type { RouteDecisionQuery } from '@app/shared/routeDecision/routeDecision.schemas.js';

// THE ONLY WRITE PATH for the routeDecision table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(routeDecision);

function whereFrom(partial: Partial<RouteDecisionRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const routeDecisionRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<RouteDecisionRow | undefined> {
    const rows = await db.select().from(routeDecision).where(and(eq(routeDecision.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<RouteDecisionRow>): Promise<RouteDecisionRow | undefined> {
    const rows = await db.select().from(routeDecision).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: RouteDecisionQuery): Promise<{ items: RouteDecisionRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(routeDecision[query.sortBy]) : desc(routeDecision[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${routeDecision.prompt}) like ${match}`, sql`lower(${routeDecision.reason}) like ${match}`, sql`lower(${routeDecision.judge}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(routeDecision).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(routeDecision).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<RouteDecisionRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(routeDecision)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<RouteDecisionRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<RouteDecisionInsert, 'createdBy'>, actor: Actor): Promise<RouteDecisionRow> {
    assertActor(actor);
    const [row] = await db.insert(routeDecision).values({ ...data, createdBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<RouteDecisionInsert, 'createdBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(routeDecision).values(rows.map((row) => ({ ...row, createdBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<RouteDecisionInsert>, actor: Actor): Promise<RouteDecisionRow | undefined> {
    assertActor(actor);
    await db.update(routeDecision).set({ ...patch }).where(eq(routeDecision.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<RouteDecisionRow>, patch: Partial<RouteDecisionInsert>, _actor: Actor): Promise<number> {
    const result = await db.update(routeDecision).set({ ...patch }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(routeDecision).where(eq(routeDecision.id, id));
    } catch (error) {
      throw referentialConflict(error, 'routeDecision', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<RouteDecisionRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: routeDecision.id }).from(routeDecision).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
