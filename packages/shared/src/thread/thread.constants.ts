// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the thread table and the schema layer can depend
// on it. Add a value here and both sides pick it up.

// Where a thread came from. `typed`: a thought of the operator's, typed or
// split out by them. `agent`: split out by a session, as execution of a larger
// piece of work. `mycroft`: one of Mycroft's own standing threads.
export const THREAD_ORIGIN = ['typed', 'agent', 'mycroft'] as const;
export type ThreadOrigin = (typeof THREAD_ORIGIN)[number];

// What a thread's work is for: the same words an agent carries. Written out
// here because one model's vocabulary may not import another's; a test holds
// the lists equal.
export const THREAD_PURPOSE = [
  'research',
  'plan',
  'build',
  'test',
  'review',
  'challenge',
  'arbitrate',
  'analyze',
  'introspect',
  'operate',
  'coordinate',
] as const;
export type ThreadPurpose = (typeof THREAD_PURPOSE)[number];

// What kind of thing a thread is. `work`: a line of work with sessions of its
// own. `helper`: an agent a session started inside itself; it has no session
// of its own, and its log is what it did. Everything a thread sets off is
// listed as a thread, so the list is threads and nothing else. `item`: the
// thread one piece of work of Mycroft's core is done in (a work item's
// `workThread_id`); the operator deals with the thread it is under, never
// with this one, so a console may leave it out.
export const THREAD_KIND = ['work', 'helper', 'item'] as const;
export type ThreadKind = (typeof THREAD_KIND)[number];

// How a thread that split out of another stands to it: `blocking` has to be
// finished before its parent can be; an `aside` is work the parent only gave
// rise to, and the parent does not wait for it.
export const THREAD_RELATION = ['blocking', 'aside'] as const;
export type ThreadRelation = (typeof THREAD_RELATION)[number];

// Whose line of work a thread is. The operator's are the ones they started or
// split. Mycroft's are its own standing lines of work (watching what is typed,
// running sessions, arranging workspaces), which only record what it did and
// are hidden unless asked for.
export const THREAD_OWNER = ['operator', 'mycroft'] as const;
export type ThreadOwner = (typeof THREAD_OWNER)[number];

// Who made the split: the operator by command, the operator by taking a
// suggestion Mycroft made while they typed, or a session that proposed it.
export const THREAD_SPLIT_BY = ['operator', 'suggestion', 'session'] as const;
export type ThreadSplitBy = (typeof THREAD_SPLIT_BY)[number];
