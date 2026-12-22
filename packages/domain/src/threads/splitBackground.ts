import { threadService } from '../thread/thread.service.js';
import { threadEntryService } from '../threadEntry/threadEntry.service.js';
import type { Thread as ThreadRow } from '@app/shared/thread/thread.schemas.js';
import type { ThreadEntry as ThreadEntryRow } from '@app/shared/threadEntry/threadEntry.schemas.js';

// How an entry in a split thread says it was first typed in the parent.
export const CARRIED = 'Carried over from';

/** What a split thread's new session is told about where the work came from. */
export async function splitBackground(
  thread: ThreadRow,
  entries: ThreadEntryRow[],
): Promise<string[]> {
  if (thread.parent_id === null) return [];
  const parent = await threadService.findById(thread.parent_id);
  if (!parent) return [];
  const asked = (await threadEntryService.findForThreads([parent.id])).filter(
    (e) => e.kind === 'prompt',
  );
  const carried = entries.filter((e) => e.outcome?.startsWith(CARRIED));
  return [
    `This thread of work split out of another one, "${parent.title}".`,
    ...(thread.splitFrom ? [`What caused the split: ${thread.splitFrom}`] : []),
    thread.relation === 'blocking'
      ? 'That thread waits on this one: it cannot be finished until this is. When the work is done, call report_result saying what changed, where it is (repo, branch, commit) and anything that thread has to do next. That report is what is sent back to it.'
      : 'That thread does not wait on this one.',
    ...(asked.length === 0
      ? []
      : [
          'What was asked in that thread, oldest first. It is background, not yours to do:',
          ...asked.map((e) => `- ${e.body}`),
        ]),
    ...(carried.length === 0
      ? []
      : [
          'These were said in that thread and belong to this work:',
          ...carried.map((e) => `- ${e.body}`),
        ]),
    '',
  ];
}
