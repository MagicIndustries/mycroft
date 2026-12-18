// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { projectRepo, type ProjectRepoRow, type ProjectRepoInsert } from './projectRepo.table.js';
import type { ProjectRepoQuery } from '@app/shared/projectRepo/projectRepo.schemas.js';

// THE ONLY WRITE PATH for the projectRepo table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(projectRepo);

function whereFrom(partial: Partial<ProjectRepoRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const projectRepoRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<ProjectRepoRow | undefined> {
    const rows = await db.select().from(projectRepo).where(and(eq(projectRepo.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<ProjectRepoRow>): Promise<ProjectRepoRow | undefined> {
    const rows = await db.select().from(projectRepo).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: ProjectRepoQuery): Promise<{ items: ProjectRepoRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(projectRepo[query.sortBy]) : desc(projectRepo[query.sortBy]);
    const search = undefined; void query.q;
    const listWhere = and(undefined, search);
    const items = await db.select().from(projectRepo).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(projectRepo).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<ProjectRepoRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(projectRepo)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<ProjectRepoRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<ProjectRepoInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<ProjectRepoRow> {
    assertActor(actor);
    const [row] = await db.insert(projectRepo).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<ProjectRepoInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(projectRepo).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<ProjectRepoInsert>, actor: Actor): Promise<ProjectRepoRow | undefined> {
    assertActor(actor);
    await db.update(projectRepo).set({ ...patch, updatedBy: actor.id }).where(eq(projectRepo.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<ProjectRepoRow>, patch: Partial<ProjectRepoInsert>, actor: Actor): Promise<number> {
    const result = await db.update(projectRepo).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(projectRepo).where(eq(projectRepo.id, id));
    } catch (error) {
      throw referentialConflict(error, 'projectRepo', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<ProjectRepoRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: projectRepo.id }).from(projectRepo).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
