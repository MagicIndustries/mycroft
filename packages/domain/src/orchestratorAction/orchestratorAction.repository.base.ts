// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { orchestratorAction, type OrchestratorActionRow, type OrchestratorActionInsert } from './orchestratorAction.table.js';
import type { OrchestratorActionQuery } from '@app/shared/orchestratorAction/orchestratorAction.schemas.js';

// THE ONLY WRITE PATH for the orchestratorAction table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(orchestratorAction);

function whereFrom(partial: Partial<OrchestratorActionRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const orchestratorActionRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<OrchestratorActionRow | undefined> {
    const rows = await db.select().from(orchestratorAction).where(and(eq(orchestratorAction.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<OrchestratorActionRow>): Promise<OrchestratorActionRow | undefined> {
    const rows = await db.select().from(orchestratorAction).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: OrchestratorActionQuery): Promise<{ items: OrchestratorActionRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(orchestratorAction[query.sortBy]) : desc(orchestratorAction[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${orchestratorAction.kind}) like ${match}`, sql`lower(${orchestratorAction.summary}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(orchestratorAction).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(orchestratorAction).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<OrchestratorActionRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(orchestratorAction)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<OrchestratorActionRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<OrchestratorActionInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<OrchestratorActionRow> {
    assertActor(actor);
    const [row] = await db.insert(orchestratorAction).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<OrchestratorActionInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(orchestratorAction).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<OrchestratorActionInsert>, actor: Actor): Promise<OrchestratorActionRow | undefined> {
    assertActor(actor);
    await db.update(orchestratorAction).set({ ...patch, updatedBy: actor.id }).where(eq(orchestratorAction.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<OrchestratorActionRow>, patch: Partial<OrchestratorActionInsert>, actor: Actor): Promise<number> {
    const result = await db.update(orchestratorAction).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(orchestratorAction).where(eq(orchestratorAction.id, id));
    } catch (error) {
      throw referentialConflict(error, 'orchestratorAction', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<OrchestratorActionRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: orchestratorAction.id }).from(orchestratorAction).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
