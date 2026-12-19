import { pgTable, bigint, integer, text, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { modelOption } from '../modelOption/modelOption.table.js';
import { user } from '../user/user.table.js';
import type {
  ModelPreferenceBasis,
  ModelPreferencePurpose,
  ModelPreferenceSource,
  ModelPreferenceStatus,
} from '@app/shared/modelPreference/modelPreference.constants.js';

export const modelPreference = pgTable('model_preference', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  purpose: varchar('purpose', { length: 255 }).$type<ModelPreferencePurpose>().notNull(),
  model_id: integer('model_id')
    .notNull()
    .references(() => modelOption.id, { onDelete: 'restrict' }),
  tier: integer('tier').notNull(),
  status: varchar('status', { length: 255 }).$type<ModelPreferenceStatus>().notNull(),
  source: varchar('source', { length: 255 }).$type<ModelPreferenceSource>().notNull(),
  basis: varchar('basis', { length: 255 }).$type<ModelPreferenceBasis>().notNull(),
  notes: text('notes'),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ModelPreferenceRow = typeof modelPreference.$inferSelect;
export type ModelPreferenceInsert = typeof modelPreference.$inferInsert;
