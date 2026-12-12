import { asc, isNull } from 'drizzle-orm';
import { db } from '#db';
import { instructionPart, type InstructionPartRow } from './instructionPart.table.js';
import { instructionPartRepositoryBase as base } from './instructionPart.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// instructionPart table; override base methods by redefining them (base.method() delegates).

export const instructionPartRepository = {
  ...base,
  // -- custom queries below --
  /** Every part still in use, in a steady order. */
  findLive: (): Promise<InstructionPartRow[]> =>
    db
      .select()
      .from(instructionPart)
      .where(isNull(instructionPart.retiredAt))
      .orderBy(asc(instructionPart.name)),
};
