import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from '#db';
import { resultPacketRepositoryBase as base } from './resultPacket.repository.base.js';
import { resultPacket, type ResultPacketRow } from './resultPacket.table.js';
import type { ResultPacketKind } from '@app/shared/resultPacket/resultPacket.constants.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// resultPacket table; override base methods by redefining them (base.method() delegates).

export const resultPacketRepository = {
  ...base,
  // -- custom queries below --
  /** The packets of these threads, oldest first, of these kinds only when named. */
  findForThreads(
    threadIds: number[],
    kinds?: readonly ResultPacketKind[],
  ): Promise<ResultPacketRow[]> {
    if (threadIds.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(resultPacket)
      .where(
        and(
          inArray(resultPacket.thread_id, threadIds),
          kinds && kinds.length > 0 ? inArray(resultPacket.kind, [...kinds]) : undefined,
        ),
      )
      .orderBy(asc(resultPacket.id));
  },
  /** A thread's newest packet of these kinds. */
  async latestFor(
    threadId: number,
    kinds: readonly ResultPacketKind[],
  ): Promise<ResultPacketRow | undefined> {
    const [row] = await db
      .select()
      .from(resultPacket)
      .where(and(eq(resultPacket.thread_id, threadId), inArray(resultPacket.kind, [...kinds])))
      .orderBy(desc(resultPacket.id))
      .limit(1);
    return row;
  },
};
