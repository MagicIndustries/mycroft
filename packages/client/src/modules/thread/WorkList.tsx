import { cn } from '../../lib/utils.js';
import { WORK_MARK, workRows } from './coreRecord.js';
import { threadApi } from './thread.api.js';

// The work list of a thread Mycroft's core speaks for: everything it has
// started for the thread, each with where it stands, in plain words.
//
// Read for this one thread from the console's own route (`GET /console/core`),
// so nothing is lost to a list's page size. The key sits under the console's
// own, so the console's live refresh refetches it; the brief reads the same
// request under the same key, so the two tabs share one answer.
export const coreQuery = (queryKey: readonly unknown[], threadId: number) => ({
  queryKey: [...queryKey, 'core', threadId],
  queryData: { query: { thread_id: threadId } },
});

export function WorkList({
  threadId,
  queryKey,
}: {
  threadId: number;
  queryKey: readonly unknown[];
}) {
  const answer = threadApi.core.useQuery(coreQuery(queryKey, threadId));
  // Nothing is drawn until the first answer, and a refresh keeps what is
  // shown until the new answer is in: the list never blanks or jumps.
  if (!answer.data) {
    return answer.isError ? (
      <p className="mb-4 text-muted-foreground">The work list could not be read.</p>
    ) : null;
  }
  if (answer.data.status !== 200) {
    return <p className="mb-4 text-muted-foreground">The work list could not be read.</p>;
  }
  const rows = workRows(answer.data.body.items);
  if (rows.length === 0) {
    return <p className="mb-4 text-muted-foreground">Nothing has been started yet.</p>;
  }
  return (
    <ul className="mb-4 space-y-1.5" aria-label="Work list">
      {rows.map((row) => {
        const mark = WORK_MARK[row.state];
        return (
          <li key={row.id} className="flex gap-1.5">
            <span aria-hidden="true" className={cn('shrink-0', mark.tone)}>
              {mark.shape}
            </span>
            <span className="min-w-0">
              <span className={cn(row.setAside && 'text-muted-foreground line-through')}>
                {row.title}
              </span>{' '}
              <span className={mark.tone}>{mark.word}</span>
              {row.restarted ? (
                <span className="block text-muted-foreground">restarted with your change</span>
              ) : null}
              {row.waitsFor ? (
                <span className="block text-muted-foreground">{row.waitsFor}</span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
