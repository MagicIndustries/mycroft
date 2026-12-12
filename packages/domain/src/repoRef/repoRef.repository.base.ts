// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { repoRef, type RepoRefRow, type RepoRefInsert } from './repoRef.table.js';
import type { RepoRefQuery } from '@app/shared/repoRef/repoRef.schemas.js';

// THE ONLY WRITE PATH for the repoRef table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(repoRef);

function whereFrom(partial: Partial<RepoRefRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const repoRefRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<RepoRefRow | undefined> {
    const rows = await db.select().from(repoRef).where(and(eq(repoRef.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<RepoRefRow>): Promise<RepoRefRow | undefined> {
    const rows = await db.select().from(repoRef).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: RepoRefQuery): Promise<{ items: RepoRefRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(repoRef[query.sortBy]) : desc(repoRef[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${repoRef.ref}) like ${match}`, sql`lower(${repoRef.sha}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(repoRef).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(repoRef).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<RepoRefRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(repoRef)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<RepoRefRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: RepoRefInsert, actor: Actor): Promise<RepoRefRow> {
    assertActor(actor);
    const [row] = await db.insert(repoRef).values({ ...data }).returning();
    return row!;
  },
  async createMany(rows: RepoRefInsert[], _actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(repoRef).values(rows.map((row) => ({ ...row })));
    return rows.length;
  },
  async update(id: number, patch: Partial<RepoRefInsert>, actor: Actor): Promise<RepoRefRow | undefined> {
    assertActor(actor);
    await db.update(repoRef).set({ ...patch }).where(eq(repoRef.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<RepoRefRow>, patch: Partial<RepoRefInsert>, _actor: Actor): Promise<number> {
    const result = await db.update(repoRef).set({ ...patch }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(repoRef).where(eq(repoRef.id, id));
    } catch (error) {
      throw referentialConflict(error, 'repoRef', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<RepoRefRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: repoRef.id }).from(repoRef).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
