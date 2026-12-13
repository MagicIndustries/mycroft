// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { deployTarget, type DeployTargetRow, type DeployTargetInsert } from './deployTarget.table.js';
import type { DeployTargetQuery } from '@app/shared/deployTarget/deployTarget.schemas.js';

// THE ONLY WRITE PATH for the deployTarget table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(deployTarget);

function whereFrom(partial: Partial<DeployTargetRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const deployTargetRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<DeployTargetRow | undefined> {
    const rows = await db.select().from(deployTarget).where(and(eq(deployTarget.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<DeployTargetRow>): Promise<DeployTargetRow | undefined> {
    const rows = await db.select().from(deployTarget).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: DeployTargetQuery): Promise<{ items: DeployTargetRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(deployTarget[query.sortBy]) : desc(deployTarget[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${deployTarget.name}) like ${match}`, sql`lower(${deployTarget.adapter}) like ${match}`, sql`lower(${deployTarget.notes}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(deployTarget).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(deployTarget).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<DeployTargetRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(deployTarget)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<DeployTargetRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<DeployTargetInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<DeployTargetRow> {
    assertActor(actor);
    const [row] = await db.insert(deployTarget).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<DeployTargetInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(deployTarget).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<DeployTargetInsert>, actor: Actor): Promise<DeployTargetRow | undefined> {
    assertActor(actor);
    await db.update(deployTarget).set({ ...patch, updatedBy: actor.id }).where(eq(deployTarget.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<DeployTargetRow>, patch: Partial<DeployTargetInsert>, actor: Actor): Promise<number> {
    const result = await db.update(deployTarget).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(deployTarget).where(eq(deployTarget.id, id));
    } catch (error) {
      throw referentialConflict(error, 'deployTarget', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<DeployTargetRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: deployTarget.id }).from(deployTarget).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
