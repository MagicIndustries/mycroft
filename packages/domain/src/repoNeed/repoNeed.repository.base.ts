// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { repoNeed, type RepoNeedRow, type RepoNeedInsert } from './repoNeed.table.js';
import type { RepoNeedQuery } from '@app/shared/repoNeed/repoNeed.schemas.js';

// THE ONLY WRITE PATH for the repoNeed table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(repoNeed);

function whereFrom(partial: Partial<RepoNeedRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const repoNeedRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<RepoNeedRow | undefined> {
    const rows = await db.select().from(repoNeed).where(and(eq(repoNeed.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<RepoNeedRow>): Promise<RepoNeedRow | undefined> {
    const rows = await db.select().from(repoNeed).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: RepoNeedQuery): Promise<{ items: RepoNeedRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(repoNeed[query.sortBy]) : desc(repoNeed[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${repoNeed.tool}) like ${match}`, sql`lower(${repoNeed.version}) like ${match}`, sql`lower(${repoNeed.why}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(repoNeed).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(repoNeed).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<RepoNeedRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(repoNeed)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<RepoNeedRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<RepoNeedInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<RepoNeedRow> {
    assertActor(actor);
    const [row] = await db.insert(repoNeed).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<RepoNeedInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(repoNeed).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<RepoNeedInsert>, actor: Actor): Promise<RepoNeedRow | undefined> {
    assertActor(actor);
    await db.update(repoNeed).set({ ...patch, updatedBy: actor.id }).where(eq(repoNeed.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<RepoNeedRow>, patch: Partial<RepoNeedInsert>, actor: Actor): Promise<number> {
    const result = await db.update(repoNeed).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(repoNeed).where(eq(repoNeed.id, id));
    } catch (error) {
      throw referentialConflict(error, 'repoNeed', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<RepoNeedRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: repoNeed.id }).from(repoNeed).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
