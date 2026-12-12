// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { partProposal, type PartProposalRow, type PartProposalInsert } from './partProposal.table.js';
import type { PartProposalQuery } from '@app/shared/partProposal/partProposal.schemas.js';

// THE ONLY WRITE PATH for the partProposal table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(partProposal);

function whereFrom(partial: Partial<PartProposalRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const partProposalRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<PartProposalRow | undefined> {
    const rows = await db.select().from(partProposal).where(and(eq(partProposal.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<PartProposalRow>): Promise<PartProposalRow | undefined> {
    const rows = await db.select().from(partProposal).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: PartProposalQuery): Promise<{ items: PartProposalRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(partProposal[query.sortBy]) : desc(partProposal[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${partProposal.name}) like ${match}`, sql`lower(${partProposal.title}) like ${match}`, sql`lower(${partProposal.kind}) like ${match}`, sql`lower(${partProposal.summary}) like ${match}`, sql`lower(${partProposal.body}) like ${match}`, sql`lower(${partProposal.note}) like ${match}`, sql`lower(${partProposal.state}) like ${match}`, sql`lower(${partProposal.answer}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(partProposal).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(partProposal).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<PartProposalRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(partProposal)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<PartProposalRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<PartProposalInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<PartProposalRow> {
    assertActor(actor);
    const [row] = await db.insert(partProposal).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<PartProposalInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(partProposal).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<PartProposalInsert>, actor: Actor): Promise<PartProposalRow | undefined> {
    assertActor(actor);
    await db.update(partProposal).set({ ...patch, updatedBy: actor.id }).where(eq(partProposal.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<PartProposalRow>, patch: Partial<PartProposalInsert>, actor: Actor): Promise<number> {
    const result = await db.update(partProposal).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(partProposal).where(eq(partProposal.id, id));
    } catch (error) {
      throw referentialConflict(error, 'partProposal', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<PartProposalRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: partProposal.id }).from(partProposal).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
