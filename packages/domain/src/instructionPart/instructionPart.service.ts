import type { Actor } from '@hodor/core';
import type {
  InstructionPartCreate,
  InstructionPartUpdate,
} from '@app/shared/instructionPart/instructionPart.schemas.js';
import { instructionPartVersionService as versions } from '../instructionPartVersion/instructionPartVersion.service.js';
import { instructionPartRepository as repo } from './instructionPart.repository.js';
import { instructionPartServiceBase as base } from './instructionPart.service.base.js';

// Owned forever — hodor never touches this file.
//
// An instruction part is one piece of what an agent works under: a rule, a
// set of notes, a skill, an agent definition. Parts are put together for a
// session when it starts (see instructions/). The text in `body` is the
// current version; every text a part has had is kept in instruction_part_version.

export type PartProblem = { error: string };
const NAME_TAKEN = 'Another part already has that name.';

export const instructionPartService = {
  ...base,
  // -- custom domain methods below --
  findLive: () => repo.findLive(),

  async create(data: InstructionPartCreate, actor: Actor) {
    const row = await base.create(data, actor);
    await versions.create(
      { part_id: row.id, version: row.version, body: row.body, note: 'First version' },
      actor,
    );
    return row;
  },

  /** As `create`, but answers a taken name with a problem to show, not a fault. */
  async add(data: InstructionPartCreate, actor: Actor) {
    if (await base.exists({ name: data.name })) return { error: NAME_TAKEN } as PartProblem;
    return this.create(data, actor);
  },

  /** Save changes. A changed body becomes the next version; the old text is kept. */
  async revise(id: number, patch: InstructionPartUpdate & { note?: string | null }, actor: Actor) {
    const current = await base.findById(id);
    if (!current) return undefined;
    const { note, ...changes } = patch;
    if (changes.name !== undefined && changes.name !== current.name)
      if (await base.exists({ name: changes.name })) return { error: NAME_TAKEN } as PartProblem;
    if (changes.body === undefined || changes.body === current.body)
      return base.update(id, changes, actor);
    const version = current.version + 1;
    const row = await repo.update(id, { ...changes, version }, actor);
    await versions.create({ part_id: id, version, body: changes.body, note: note ?? null }, actor);
    return row;
  },

  /** Stop giving a part to sessions. Its record and versions stay. */
  retire: (id: number, actor: Actor, now = new Date()) =>
    repo.update(id, { retiredAt: now }, actor),
};
