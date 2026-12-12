// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { secret, type SecretRow, type SecretInsert } from './secret.table.js';
import type { SecretQuery } from '@app/shared/secret/secret.schemas.js';

// THE ONLY WRITE PATH for the secret table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(secret);

function whereFrom(partial: Partial<SecretRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const secretRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<SecretRow | undefined> {
    const rows = await db.select().from(secret).where(and(eq(secret.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<SecretRow>): Promise<SecretRow | undefined> {
    const rows = await db.select().from(secret).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: SecretQuery): Promise<{ items: SecretRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(secret[query.sortBy]) : desc(secret[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${secret.name}) like ${match}`, sql`lower(${secret.service}) like ${match}`, sql`lower(${secret.level}) like ${match}`, sql`lower(${secret.environment}) like ${match}`, sql`lower(${secret.organisation}) like ${match}`, sql`lower(${secret.description}) like ${match}`, sql`lower(${secret.provider}) like ${match}`, sql`lower(${secret.ref}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(secret).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(secret).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<SecretRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(secret)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<SecretRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<SecretInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<SecretRow> {
    assertActor(actor);
    const [row] = await db.insert(secret).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<SecretInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(secret).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<SecretInsert>, actor: Actor): Promise<SecretRow | undefined> {
    assertActor(actor);
    await db.update(secret).set({ ...patch, updatedBy: actor.id }).where(eq(secret.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<SecretRow>, patch: Partial<SecretInsert>, actor: Actor): Promise<number> {
    const result = await db.update(secret).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(secret).where(eq(secret.id, id));
    } catch (error) {
      throw referentialConflict(error, 'secret', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<SecretRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: secret.id }).from(secret).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
