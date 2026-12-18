// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { project, type ProjectRow, type ProjectInsert } from './project.table.js';
import type { ProjectQuery } from '@app/shared/project/project.schemas.js';

// THE ONLY WRITE PATH for the project table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(project);

function whereFrom(partial: Partial<ProjectRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const projectRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<ProjectRow | undefined> {
    const rows = await db.select().from(project).where(and(eq(project.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<ProjectRow>): Promise<ProjectRow | undefined> {
    const rows = await db.select().from(project).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: ProjectQuery): Promise<{ items: ProjectRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(project[query.sortBy]) : desc(project[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${project.name}) like ${match}`, sql`lower(${project.description}) like ${match}`, sql`lower(${project.kind}) like ${match}`, sql`lower(${project.aliases}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(project).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(project).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<ProjectRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(project)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<ProjectRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<ProjectInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<ProjectRow> {
    assertActor(actor);
    const [row] = await db.insert(project).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<ProjectInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(project).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<ProjectInsert>, actor: Actor): Promise<ProjectRow | undefined> {
    assertActor(actor);
    await db.update(project).set({ ...patch, updatedBy: actor.id }).where(eq(project.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<ProjectRow>, patch: Partial<ProjectInsert>, actor: Actor): Promise<number> {
    const result = await db.update(project).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(project).where(eq(project.id, id));
    } catch (error) {
      throw referentialConflict(error, 'project', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<ProjectRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: project.id }).from(project).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
