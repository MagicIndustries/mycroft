// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { projectFolder, type ProjectFolderRow, type ProjectFolderInsert } from './projectFolder.table.js';
import type { ProjectFolderQuery } from '@app/shared/projectFolder/projectFolder.schemas.js';

// THE ONLY WRITE PATH for the projectFolder table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(projectFolder);

function whereFrom(partial: Partial<ProjectFolderRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const projectFolderRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<ProjectFolderRow | undefined> {
    const rows = await db.select().from(projectFolder).where(and(eq(projectFolder.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<ProjectFolderRow>): Promise<ProjectFolderRow | undefined> {
    const rows = await db.select().from(projectFolder).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: ProjectFolderQuery): Promise<{ items: ProjectFolderRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(projectFolder[query.sortBy]) : desc(projectFolder[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${projectFolder.path}) like ${match}`, sql`lower(${projectFolder.label}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(projectFolder).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(projectFolder).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<ProjectFolderRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(projectFolder)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<ProjectFolderRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<ProjectFolderInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<ProjectFolderRow> {
    assertActor(actor);
    const [row] = await db.insert(projectFolder).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<ProjectFolderInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(projectFolder).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<ProjectFolderInsert>, actor: Actor): Promise<ProjectFolderRow | undefined> {
    assertActor(actor);
    await db.update(projectFolder).set({ ...patch, updatedBy: actor.id }).where(eq(projectFolder.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<ProjectFolderRow>, patch: Partial<ProjectFolderInsert>, actor: Actor): Promise<number> {
    const result = await db.update(projectFolder).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(projectFolder).where(eq(projectFolder.id, id));
    } catch (error) {
      throw referentialConflict(error, 'projectFolder', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<ProjectFolderRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: projectFolder.id }).from(projectFolder).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
