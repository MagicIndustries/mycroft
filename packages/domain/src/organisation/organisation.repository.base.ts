// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { organisation, type OrganisationRow, type OrganisationInsert } from './organisation.table.js';
import type { OrganisationQuery } from '@app/shared/organisation/organisation.schemas.js';

// THE ONLY WRITE PATH for the organisation table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(organisation);

function whereFrom(partial: Partial<OrganisationRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const organisationRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<OrganisationRow | undefined> {
    const rows = await db.select().from(organisation).where(and(eq(organisation.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<OrganisationRow>): Promise<OrganisationRow | undefined> {
    const rows = await db.select().from(organisation).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: OrganisationQuery): Promise<{ items: OrganisationRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(organisation[query.sortBy]) : desc(organisation[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${organisation.name}) like ${match}`, sql`lower(${organisation.notes}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(organisation).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(organisation).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<OrganisationRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(organisation)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<OrganisationRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<OrganisationInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<OrganisationRow> {
    assertActor(actor);
    const [row] = await db.insert(organisation).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<OrganisationInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(organisation).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<OrganisationInsert>, actor: Actor): Promise<OrganisationRow | undefined> {
    assertActor(actor);
    await db.update(organisation).set({ ...patch, updatedBy: actor.id }).where(eq(organisation.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<OrganisationRow>, patch: Partial<OrganisationInsert>, actor: Actor): Promise<number> {
    const result = await db.update(organisation).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(organisation).where(eq(organisation.id, id));
    } catch (error) {
      throw referentialConflict(error, 'organisation', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<OrganisationRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: organisation.id }).from(organisation).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
