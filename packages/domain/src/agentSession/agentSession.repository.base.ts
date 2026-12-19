// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, asc, desc, eq, getTableColumns, sql, or } from 'drizzle-orm';
import { assertActor, referentialConflict, type Actor } from '@hodor/core';
import { db } from '#db';
import { agentSession, type AgentSessionRow, type AgentSessionInsert } from './agentSession.table.js';
import type { AgentSessionQuery } from '@app/shared/agentSession/agentSession.schemas.js';

// THE ONLY WRITE PATH for the agentSession table: every write takes the acting user;
// the audit triplet is stamped here and nowhere else.

const columns = getTableColumns(agentSession);

function whereFrom(partial: Partial<AgentSessionRow>) {
  const conditions = Object.entries(partial).map(([key, value]) =>
    eq(columns[key as keyof typeof columns], value as never),
  );
  return conditions.length > 0 ? and(...conditions) : undefined;
}



export const agentSessionRepositoryBase = {
  // ---- reads ----
  async findById(id: number): Promise<AgentSessionRow | undefined> {
    const rows = await db.select().from(agentSession).where(and(eq(agentSession.id, id), undefined)).limit(1);
    return rows[0];
  },
  async findOne(where: Partial<AgentSessionRow>): Promise<AgentSessionRow | undefined> {
    const rows = await db.select().from(agentSession).where(and(whereFrom(where), undefined)).limit(1);
    return rows[0];
  },
  async findMany(query: AgentSessionQuery): Promise<{ items: AgentSessionRow[]; total: number }> {
    const order = query.sortDir === 'asc' ? asc(agentSession[query.sortBy]) : desc(agentSession[query.sortBy]);
    const match = query.q ? `%${query.q.toLowerCase()}%` : null;
    const search = match
      ? or(sql`lower(${agentSession.externalId}) like ${match}`, sql`lower(${agentSession.title}) like ${match}`, sql`lower(${agentSession.cwd}) like ${match}`, sql`lower(${agentSession.kind}) like ${match}`, sql`lower(${agentSession.launch}) like ${match}`, sql`lower(${agentSession.state}) like ${match}`, sql`lower(${agentSession.lastMessage}) like ${match}`, sql`lower(${agentSession.task}) like ${match}`, sql`lower(${agentSession.model}) like ${match}`, sql`lower(${agentSession.permissionMode}) like ${match}`, sql`lower(${agentSession.note}) like ${match}`, sql`lower(${agentSession.needs}) like ${match}`, sql`lower(${agentSession.needsNote}) like ${match}`, sql`lower(${agentSession.modelSeen}) like ${match}`, sql`lower(${agentSession.effort}) like ${match}`, sql`lower(${agentSession.purpose}) like ${match}`, sql`lower(${agentSession.startedBy}) like ${match}`)
      : undefined;
    const listWhere = and(undefined, search);
    const items = await db.select().from(agentSession).where(listWhere)
      .orderBy(order).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    const counted = await db.select({ n: sql<number>`count(*)` }).from(agentSession).where(listWhere);
    return { items, total: Number(counted[0]?.n ?? 0) };
  },
  async count(where?: Partial<AgentSessionRow>): Promise<number> {
    const rows = await db.select({ n: sql<number>`count(*)` }).from(agentSession)
      .where(and(where ? whereFrom(where) : undefined, undefined));
    return Number(rows[0]?.n ?? 0);
  },
  async exists(where: Partial<AgentSessionRow>): Promise<boolean> {
    return (await this.count(where)) > 0;
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<AgentSessionInsert, 'createdBy' | 'updatedBy'>, actor: Actor): Promise<AgentSessionRow> {
    assertActor(actor);
    const [row] = await db.insert(agentSession).values({ ...data, createdBy: actor.id, updatedBy: actor.id }).returning();
    return row!;
  },
  async createMany(rows: Omit<AgentSessionInsert, 'createdBy' | 'updatedBy'>[], actor: Actor): Promise<number> {
    if (rows.length === 0) return 0;
    await db.insert(agentSession).values(rows.map((row) => ({ ...row, createdBy: actor.id, updatedBy: actor.id })));
    return rows.length;
  },
  async update(id: number, patch: Partial<AgentSessionInsert>, actor: Actor): Promise<AgentSessionRow | undefined> {
    assertActor(actor);
    await db.update(agentSession).set({ ...patch, updatedBy: actor.id }).where(eq(agentSession.id, id));
    return this.findById(id);
  },
  async updateMany(where: Partial<AgentSessionRow>, patch: Partial<AgentSessionInsert>, actor: Actor): Promise<number> {
    const result = await db.update(agentSession).set({ ...patch, updatedBy: actor.id }).where(whereFrom(where));
    return (result.rowCount ?? 0);
  },
  async remove(id: number, actor: Actor): Promise<boolean> {
    assertActor(actor);
    try {
      await db.delete(agentSession).where(eq(agentSession.id, id));
    } catch (error) {
      throw referentialConflict(error, 'agentSession', id) ?? error;
    }
    return true;
  },
  async removeMany(where: Partial<AgentSessionRow>, actor: Actor): Promise<number> {
    const targets = await db.select({ id: agentSession.id }).from(agentSession).where(whereFrom(where));
    for (const target of targets) await this.remove(target.id, actor);
    return targets.length;
  },

};
