// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { secretGrant, type SecretGrantRow, type SecretGrantInsert } from './secretGrant.table.js';
import type { SecretGrantQuery } from '@app/shared/secretGrant/secretGrant.schemas.js';

// THE ONLY WRITE PATH for the secretGrant table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(secretGrant);

function whereFrom(partial: Partial<SecretGrantRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const secretGrantRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<SecretGrantRow | undefined> {
    const rows = await db.select().from(secretGrant).where(and(eq(secretGrant.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<SecretGrantRow>): Promise<SecretGrantRow | undefined> {
    const rows = await db.select().from(secretGrant).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: SecretGrantQuery): Promise<{ items: SecretGrantRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(secretGrant[query.sortBy]) : desc(secretGrant[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${secretGrant.reason}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(secretGrant).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(secretGrant).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<SecretGrantRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(secretGrant)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<SecretGrantRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<SecretGrantInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<SecretGrantRow> {
    assertActor(actor);
    const [row] = await db.insert(secretGrant).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<SecretGrantInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(secretGrant).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<SecretGrantInsert>, actor: Actor): Promise<SecretGrantRow | undefined> {
    assertActor(actor);
    await db.update(secretGrant).set({ ...patch, updatedBy: actor.id }).where(eq(secretGrant.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<SecretGrantRow>, patch: Partial<SecretGrantInsert>, actor: Actor): Promise<number> {
    const result = await db.update(secretGrant).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(secretGrant).where(eq(secretGrant.id, id));
    } catch (error) {
      throw referentialConflict(error, 'secretGrant', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<SecretGrantRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: secretGrant.id }).from(secretGrant).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
