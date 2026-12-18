import { eq } from 'drizzle-orm';
import { db } from '#db';
import { machineRepositoryBase as base } from './machine.repository.base.js';
import { machine, type MachineRow } from './machine.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// machine table; override base methods by redefining them (base.method() delegates).

export const machineRepository = {
  ...base,
  // -- custom queries below --
  async findByHostname(hostname: string): Promise<MachineRow | undefined> {
    return (await db.select().from(machine).where(eq(machine.hostname, hostname)).limit(1))[0];
  },
};
