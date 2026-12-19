import { AsyncLocalStorage } from 'node:async_hooks';

// Which of the operator's threads a piece of Mycroft's own work is being done
// for, carried to whatever that work calls. It is how a model call made deep
// inside naming or routing knows its thread without every function between
// being handed one. A leaf: it imports nothing of the app.

const store = new AsyncLocalStorage<{ thread_id: number | null }>();

/** Do `work` as being for this thread (or for none). */
export const forThread = <T>(thread_id: number | null, work: () => Promise<T>): Promise<T> =>
  store.run({ thread_id }, work);

/** The thread the work now running is for; null when it is for none, or not said. */
export const currentThread = (): number | null => store.getStore()?.thread_id ?? null;
