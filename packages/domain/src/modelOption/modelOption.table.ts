import { pgTable, bigint, boolean, text, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { user } from '../user/user.table.js';
import type { ModelOptionRuntime } from '@app/shared/modelOption/modelOption.constants.js';

export const modelOption = pgTable('model_option', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  name: text('name').notNull(),
  runtime: varchar('runtime', { length: 255 }).$type<ModelOptionRuntime>().notNull(),
  modelRef: text('model_ref').notNull(),
  guidance: text('guidance').notNull(),
  enabled: boolean('enabled').notNull().default(false),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ModelOptionRow = typeof modelOption.$inferSelect;
export type ModelOptionInsert = typeof modelOption.$inferInsert;
