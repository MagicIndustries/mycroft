// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { connection, type ConnectionRow, type ConnectionInsert } from './connection.table.js';
import type { ConnectionQuery } from '@app/shared/connection/connection.schemas.js';

// THE ONLY WRITE PATH for the connection table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(connection);

function whereFrom(partial: Partial<ConnectionRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const connectionRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<ConnectionRow | undefined> {
    const rows = await db.select().from(connection).where(and(eq(connection.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<ConnectionRow>): Promise<ConnectionRow | undefined> {
    const rows = await db.select().from(connection).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: ConnectionQuery): Promise<{ items: ConnectionRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(connection[query.sortBy]) : desc(connection[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${connection.name}) like ${match}`, sql`lower(${connection.service}) like ${match}`, sql`lower(${connection.kind}) like ${match}`, sql`lower(${connection.command}) like ${match}`, sql`lower(${connection.envVar}) like ${match}`, sql`lower(${connection.organisation}) like ${match}`, sql`lower(${connection.notes}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(connection).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(connection).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<ConnectionRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(connection)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<ConnectionRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<ConnectionInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<ConnectionRow> {
    assertActor(actor);
    const [row] = await db.insert(connection).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<ConnectionInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(connection).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<ConnectionInsert>, actor: Actor): Promise<ConnectionRow | undefined> {
    assertActor(actor);
    await db.update(connection).set({ ...patch, updatedBy: actor.id }).where(eq(connection.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<ConnectionRow>, patch: Partial<ConnectionInsert>, actor: Actor): Promise<number> {
    const result = await db.update(connection).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(connection).where(eq(connection.id, id));
    } catch (error) {
      throw referentialConflict(error, 'connection', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<ConnectionRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: connection.id }).from(connection).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
