// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { repo, type RepoRow, type RepoInsert } from './repo.table.js';
import type { RepoQuery } from '@app/shared/repo/repo.schemas.js';

// THE ONLY WRITE PATH for the repo table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(repo);

function whereFrom(partial: Partial<RepoRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const repoRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<RepoRow | undefined> {
    const rows = await db.select().from(repo).where(and(eq(repo.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<RepoRow>): Promise<RepoRow | undefined> {
    const rows = await db.select().from(repo).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: RepoQuery): Promise<{ items: RepoRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(repo[query.sortBy]) : desc(repo[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${repo.name}) like ${match}`, sql`lower(${repo.remoteUrl}) like ${match}`, sql`lower(${repo.defaultBranch}) like ${match}`, sql`lower(${repo.notes}) like ${match}`, sql`lower(${repo.aliases}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(repo).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(repo).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<RepoRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(repo)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<RepoRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<RepoInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<RepoRow> {
    assertActor(actor);
    const [row] = await db.insert(repo).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<RepoInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(repo).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<RepoInsert>, actor: Actor): Promise<RepoRow | undefined> {
    assertActor(actor);
    await db.update(repo).set({ ...patch, updatedBy: actor.id }).where(eq(repo.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<RepoRow>, patch: Partial<RepoInsert>, actor: Actor): Promise<number> {
    const result = await db.update(repo).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(repo).where(eq(repo.id, id));
    } catch (error) {
      throw referentialConflict(error, 'repo', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<RepoRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: repo.id }).from(repo).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
