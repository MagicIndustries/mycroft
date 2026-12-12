// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { instructionPart, type InstructionPartRow, type InstructionPartInsert } from './instructionPart.table.js';
import type { InstructionPartQuery } from '@app/shared/instructionPart/instructionPart.schemas.js';

// THE ONLY WRITE PATH for the instructionPart table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(instructionPart);

function whereFrom(partial: Partial<InstructionPartRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const instructionPartRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<InstructionPartRow | undefined> {
    const rows = await db.select().from(instructionPart).where(and(eq(instructionPart.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<InstructionPartRow>): Promise<InstructionPartRow | undefined> {
    const rows = await db.select().from(instructionPart).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: InstructionPartQuery): Promise<{ items: InstructionPartRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(instructionPart[query.sortBy]) : desc(instructionPart[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${instructionPart.name}) like ${match}`, sql`lower(${instructionPart.title}) like ${match}`, sql`lower(${instructionPart.kind}) like ${match}`, sql`lower(${instructionPart.layer}) like ${match}`, sql`lower(${instructionPart.scope}) like ${match}`, sql`lower(${instructionPart.summary}) like ${match}`, sql`lower(${instructionPart.body}) like ${match}`, sql`lower(${instructionPart.source}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(instructionPart).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(instructionPart).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<InstructionPartRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(instructionPart)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<InstructionPartRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<InstructionPartInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<InstructionPartRow> {
    assertActor(actor);
    const [row] = await db.insert(instructionPart).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<InstructionPartInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(instructionPart).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<InstructionPartInsert>, actor: Actor): Promise<InstructionPartRow | undefined> {
    assertActor(actor);
    await db.update(instructionPart).set({ ...patch, updatedBy: actor.id }).where(eq(instructionPart.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<InstructionPartRow>, patch: Partial<InstructionPartInsert>, actor: Actor): Promise<number> {
    const result = await db.update(instructionPart).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(instructionPart).where(eq(instructionPart.id, id));
    } catch (error) {
      throw referentialConflict(error, 'instructionPart', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<InstructionPartRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: instructionPart.id }).from(instructionPart).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
