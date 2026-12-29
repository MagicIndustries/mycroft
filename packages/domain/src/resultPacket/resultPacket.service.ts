import type { Actor } from '@hodor/core';
import type { ResultPacketKind } from '@app/shared/resultPacket/resultPacket.constants.js';
import {
  ResultPacketCreateSchema,
  type ResultPacketCreate,
} from '@app/shared/resultPacket/resultPacket.schemas.js';
import { resultPacketRepository as repo } from './resultPacket.repository.js';
import { resultPacketServiceBase as base } from './resultPacket.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const resultPacketService = {
  ...base,
  // -- custom domain methods below --
  /**
   * Put a packet in the store. Checked against the contract whoever wrote it,
   * an agent's or Mycroft's own code, so a malformed packet is refused at the
   * door rather than read wrongly later.
   */
  record(input: ResultPacketCreate, actor: Actor) {
    return base.create(ResultPacketCreateSchema.parse(input), actor);
  },
  findForThreads: (threadIds: number[], kinds?: readonly ResultPacketKind[]) =>
    repo.findForThreads(threadIds, kinds),
  latestFor: (threadId: number, kinds: readonly ResultPacketKind[]) =>
    repo.latestFor(threadId, kinds),
};
