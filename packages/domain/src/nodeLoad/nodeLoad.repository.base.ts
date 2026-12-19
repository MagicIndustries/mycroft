// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { nodeLoad, type NodeLoadRow, type NodeLoadInsert } from './nodeLoad.table.js';
import type { NodeLoadQuery } from '@app/shared/nodeLoad/nodeLoad.schemas.js';

// THE ONLY WRITE PATH for the nodeLoad table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(nodeLoad);

function whereFrom(partial: Partial<NodeLoadRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const nodeLoadRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<NodeLoadRow | undefined> {
    const rows = await db.select().from(nodeLoad).where(and(eq(nodeLoad.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<NodeLoadRow>): Promise<NodeLoadRow | undefined> {
    const rows = await db.select().from(nodeLoad).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: NodeLoadQuery): Promise<{ items: NodeLoadRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(nodeLoad[query.sortBy]) : desc(nodeLoad[query.sortBy]);
    const search = undefined; void query.q;
    const listWhere = and(undefined, search);
    const items = await db.select().from(nodeLoad).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(nodeLoad).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<NodeLoadRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(nodeLoad)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<NodeLoadRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<NodeLoadInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<NodeLoadRow> {
    assertActor(actor);
    const [row] = await db.insert(nodeLoad).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<NodeLoadInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(nodeLoad).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<NodeLoadInsert>, actor: Actor): Promise<NodeLoadRow | undefined> {
    assertActor(actor);
    await db.update(nodeLoad).set({ ...patch, updatedBy: actor.id }).where(eq(nodeLoad.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<NodeLoadRow>, patch: Partial<NodeLoadInsert>, actor: Actor): Promise<number> {
    const result = await db.update(nodeLoad).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(nodeLoad).where(eq(nodeLoad.id, id));
    } catch (error) {
      throw referentialConflict(error, 'nodeLoad', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<NodeLoadRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: nodeLoad.id }).from(nodeLoad).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
