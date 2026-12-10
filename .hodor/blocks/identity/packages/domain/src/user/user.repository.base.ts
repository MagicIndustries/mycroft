// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { user, type UserRow, type UserInsert } from './user.table.js';
import { userOwned } from '../userOwned.gen.js';
import type { UserQuery } from '@app/shared/user/user.schemas.js';

// THE ONLY WRITE PATH for the user table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(user);

function whereFrom(partial: Partial<UserRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}

export const userRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<UserRow | undefined> {
    const rows = await db
      .select()
      .from(user)
      .where(and(eq(user.id, id), undefined))
      .limit(1);
    return rows[0];
  },
  async findOne(where: Partial<UserRow>): Promise<UserRow | undefined> {
    const rows = await db
      .select()
      .from(user)
      .where(and(whereFrom(where), undefined))
      .limit(1);
    return rows[0];
  },
  async findMany(query: UserQuery): Promise<{ items: UserRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(user[query.sortBy]) : desc(user[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const listWhere = match ? sql`lower(${user.email}) like ${match}` : undefined;
    const items = await db
      .select()
      .from(user)
      .where(listWhere)
      .orderBy(order)
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(user).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<UserRow>): Promise<number> {
    const rows = await db
      .select({ n: sql<number>`count(*)` })
      .from(user)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<UserRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<UserInsert, 'auditUser_id'>, actor: Actor): Promise<UserRow> {
    assertActor(actor);
    const result = await db
      .insert(user)
      .values({ ...data, auditUser_id: actor.id })
      .returning();
    return (await this.findById(result[0]!.id))!;
  },
  async createMany(rows: Omit<UserInsert, 'auditUser_id'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(user).values(rows.map((row) => ({ ...row, auditUser_id: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<UserInsert>, actor: Actor): Promise<UserRow | undefined> {
    assertActor(actor);
    await db
      .update(user)
      .set({ ...patch, auditUser_id: actor.id })
      .where(eq(user.id, id));
    return this.findById(id);
  },
  async updateMany(
    where: Partial<UserRow>,
    patch: Partial<UserInsert>,
    actor: Actor,
  ): Promise<number> {
    const result = await db
      .update(user)
      .set({ ...patch, auditUser_id: actor.id })
      .where(whereFrom(where));
    return result.rowCount ?? 0;
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    // Identity's audit stamps are keys to user, `restrict`
    // (identity-keyed-audit/03): a user who granted a role or wrote a
    // permission cannot be deleted out from under those rows, and that refusal
    // is a 409 naming the table, not a 500.
    //
    // The rows the user OWNS are removed first, in the same transaction,
    // though the schema cascades most of them anyway. Left to the cascade, a row owned by the user
    // and stamped by them is refused or allowed depending on which constraint
    // fires first: PostgreSQL orders its triggers by name, which embeds an
    // object id, and MySQL refuses when the stamp key was added after the
    // cascade. Measured on both. Whatever still names the user after this is a
    // real refusal.
    try {
      await db.transaction(async () => {
        // Every table `hodor sync` found holding rows this user owns —
        // identity's own five, an app's ref(User, cascade) models, and any
        // `// hodor-user-owned:` marker (userOwned.gen.ts, schema-grammar/12).
        for (const { table, column } of userOwned) {
          await db.execute(sql`delete from ${table} where ${column} = ${id}`);
        }
        await db.delete(user).where(eq(user.id, id));
      });
    } catch (error) {
      throw referentialConflict(error, 'user', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<UserRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: user.id }).from(user).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },
};
