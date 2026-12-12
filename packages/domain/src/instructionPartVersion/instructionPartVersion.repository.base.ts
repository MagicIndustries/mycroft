// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { instructionPartVersion, type InstructionPartVersionRow, type InstructionPartVersionInsert } from './instructionPartVersion.table.js';
import type { InstructionPartVersionQuery } from '@app/shared/instructionPartVersion/instructionPartVersion.schemas.js';

// THE ONLY WRITE PATH for the instructionPartVersion table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(instructionPartVersion);

function whereFrom(partial: Partial<InstructionPartVersionRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const instructionPartVersionRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<InstructionPartVersionRow | undefined> {
    const rows = await db.select().from(instructionPartVersion).where(and(eq(instructionPartVersion.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<InstructionPartVersionRow>): Promise<InstructionPartVersionRow | undefined> {
    const rows = await db.select().from(instructionPartVersion).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: InstructionPartVersionQuery): Promise<{ items: InstructionPartVersionRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(instructionPartVersion[query.sortBy]) : desc(instructionPartVersion[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${instructionPartVersion.body}) like ${match}`, sql`lower(${instructionPartVersion.note}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(instructionPartVersion).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(instructionPartVersion).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<InstructionPartVersionRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(instructionPartVersion)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<InstructionPartVersionRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<InstructionPartVersionInsert, 'createdBy'>, actor: Actor): Promise<InstructionPartVersionRow> {
    assertActor(actor);
    const [row] = await db.insert(instructionPartVersion).values({ ...data, createdBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<InstructionPartVersionInsert, 'createdBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(instructionPartVersion).values(rows.map((row) => ({ ...row, createdBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<InstructionPartVersionInsert>, actor: Actor): Promise<InstructionPartVersionRow | undefined> {
    assertActor(actor);
    await db.update(instructionPartVersion).set({ ...patch }).where(eq(instructionPartVersion.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<InstructionPartVersionRow>, patch: Partial<InstructionPartVersionInsert>, _actor: Actor): Promise<number> {
    const result = await db.update(instructionPartVersion).set({ ...patch }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(instructionPartVersion).where(eq(instructionPartVersion.id, id));
    } catch (error) {
      throw referentialConflict(error, 'instructionPartVersion', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<InstructionPartVersionRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: instructionPartVersion.id }).from(instructionPartVersion).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
