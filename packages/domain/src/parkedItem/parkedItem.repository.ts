import { asc, ne } from 'drizzle-orm';
import { db } from '#db';
import { parkedItemRepositoryBase as base } from './parkedItem.repository.base.js';
import { parkedItem, type ParkedItemRow } from './parkedItem.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// parkedItem table; override base methods by redefining them (base.method() delegates).

export const parkedItemRepository = {
  ...base,
  // -- custom queries below --
  /** Everything parked and not yet dealt with, oldest first. */
  findOpen(): Promise<ParkedItemRow[]> {
    return db
      .select()
      .from(parkedItem)
      .where(ne(parkedItem.status, 'done'))
      .orderBy(asc(parkedItem.id));
  },
};
