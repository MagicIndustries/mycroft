// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { machine, type MachineRow, type MachineInsert } from './machine.table.js';
import type { MachineQuery } from '@app/shared/machine/machine.schemas.js';

// THE ONLY WRITE PATH for the machine table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(machine);

function whereFrom(partial: Partial<MachineRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const machineRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<MachineRow | undefined> {
    const rows = await db.select().from(machine).where(and(eq(machine.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<MachineRow>): Promise<MachineRow | undefined> {
    const rows = await db.select().from(machine).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: MachineQuery): Promise<{ items: MachineRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(machine[query.sortBy]) : desc(machine[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${machine.name}) like ${match}`, sql`lower(${machine.hostname}) like ${match}`, sql`lower(${machine.platform}) like ${match}`, sql`lower(${machine.reposRoot}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(machine).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(machine).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<MachineRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(machine)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<MachineRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<MachineInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<MachineRow> {
    assertActor(actor);
    const [row] = await db.insert(machine).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<MachineInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(machine).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<MachineInsert>, actor: Actor): Promise<MachineRow | undefined> {
    assertActor(actor);
    await db.update(machine).set({ ...patch, updatedBy: actor.id }).where(eq(machine.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<MachineRow>, patch: Partial<MachineInsert>, actor: Actor): Promise<number> {
    const result = await db.update(machine).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(machine).where(eq(machine.id, id));
    } catch (error) {
      throw referentialConflict(error, 'machine', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<MachineRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: machine.id }).from(machine).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
