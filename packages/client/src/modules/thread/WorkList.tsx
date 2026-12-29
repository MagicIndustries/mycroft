import { cn } from '../../lib/utils.js';
import { workItemApi } from '../workItem/workItem.api.js';
import { WORK_MARK, type WorkItemLike, workRows } from './coreRecord.js';

// The work list of a thread Mycroft's core speaks for: everything it has
// started for the thread, each with where it stands, in plain words.
//
// The generated list route has no filter by thread, so this reads the newest
// page of every thread's items (200, the most the route gives) and keeps this
// thread's in the browser. The key sits under the console's own, so the
// console's live refresh refetches it; it is the same for every thread, so
// moving between threads shows what is already held with no blank moment.
const NEWEST = { page: 1, pageSize: 200, sortBy: 'id', sortDir: 'desc' } as const;

export function WorkList({
  threadId,
  queryKey,
}: {
  threadId: number;
  queryKey: readonly unknown[];
}) {
  const answer = workItemApi.list.useQuery({
    queryKey: [...queryKey, 'core', 'workItems'],
    queryData: { query: NEWEST },
  });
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
  const rows = workRows(answer.data.body.items as WorkItemLike[], threadId);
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
            </span>
          </li>
        );
      })}
    </ul>
  );
}
