import { count, inArray, sum } from 'drizzle-orm';
import { db } from '#db';
import { ownCall } from './ownCall.table.js';
import { ownCallRepositoryBase as base } from './ownCall.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// ownCall table; override base methods by redefining them (base.method() delegates).

export interface ThreadCallUse {
  thread_id: number;
  input: number;
  cacheWrite: number;
  cacheRead: number;
  output: number;
  calls: number;
}

export const ownCallRepository = {
  ...base,
  // -- custom queries below --
  /** What Mycroft's own calls for each of these threads have used, a row a thread that has any. */
  async useByThread(threadIds: number[]): Promise<ThreadCallUse[]> {
    if (threadIds.length === 0) return [];
    const rows = await db
      .select({
        thread_id: ownCall.thread_id,
        input: sum(ownCall.tokensInput),
        cacheWrite: sum(ownCall.tokensCacheWrite),
        cacheRead: sum(ownCall.tokensCacheRead),
        output: sum(ownCall.tokensOutput),
        calls: count(),
      })
      .from(ownCall)
      .where(inArray(ownCall.thread_id, threadIds))
      .groupBy(ownCall.thread_id);
    return rows.flatMap((row) =>
      row.thread_id === null
        ? []
        : [
            {
              thread_id: row.thread_id,
              input: Number(row.input ?? 0),
              cacheWrite: Number(row.cacheWrite ?? 0),
              cacheRead: Number(row.cacheRead ?? 0),
              output: Number(row.output ?? 0),
              calls: row.calls,
            },
          ],
    );
  },
};
