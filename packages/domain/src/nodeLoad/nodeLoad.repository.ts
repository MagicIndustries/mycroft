import { desc, eq } from 'drizzle-orm';
import { db } from '#db';
import { machine } from '../machine/machine.table.js';
import { nodeLoad, type NodeLoadRow } from './nodeLoad.table.js';
import { nodeLoadRepositoryBase as base } from './nodeLoad.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// nodeLoad table; override base methods by redefining them (base.method() delegates).

export const nodeLoadRepository = {
  ...base,
  // -- custom queries below --
  /** The newest reading of each machine, with the machine's name. */
  findLatest(): Promise<{ load: NodeLoadRow; name: string }[]> {
    return db
      .selectDistinctOn([nodeLoad.machine_id], { load: nodeLoad, name: machine.name })
      .from(nodeLoad)
      .innerJoin(machine, eq(machine.id, nodeLoad.machine_id))
      .orderBy(nodeLoad.machine_id, desc(nodeLoad.id));
  },
};
