// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { projectArea, type ProjectAreaRow, type ProjectAreaInsert } from './projectArea.table.js';
import type { ProjectAreaQuery } from '@app/shared/projectArea/projectArea.schemas.js';

// THE ONLY WRITE PATH for the projectArea table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(projectArea);

function whereFrom(partial: Partial<ProjectAreaRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const projectAreaRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<ProjectAreaRow | undefined> {
    const rows = await db.select().from(projectArea).where(and(eq(projectArea.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<ProjectAreaRow>): Promise<ProjectAreaRow | undefined> {
    const rows = await db.select().from(projectArea).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: ProjectAreaQuery): Promise<{ items: ProjectAreaRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(projectArea[query.sortBy]) : desc(projectArea[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${projectArea.path}) like ${match}`, sql`lower(${projectArea.what}) like ${match}`, sql`lower(${projectArea.source}) like ${match}`, sql`lower(${projectArea.status}) like ${match}`, sql`lower(${projectArea.note}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(projectArea).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(projectArea).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<ProjectAreaRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(projectArea)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<ProjectAreaRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<ProjectAreaInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<ProjectAreaRow> {
    assertActor(actor);
    const [row] = await db.insert(projectArea).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<ProjectAreaInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(projectArea).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<ProjectAreaInsert>, actor: Actor): Promise<ProjectAreaRow | undefined> {
    assertActor(actor);
    await db.update(projectArea).set({ ...patch, updatedBy: actor.id }).where(eq(projectArea.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<ProjectAreaRow>, patch: Partial<ProjectAreaInsert>, actor: Actor): Promise<number> {
    const result = await db.update(projectArea).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(projectArea).where(eq(projectArea.id, id));
    } catch (error) {
      throw referentialConflict(error, 'projectArea', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<ProjectAreaRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: projectArea.id }).from(projectArea).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
