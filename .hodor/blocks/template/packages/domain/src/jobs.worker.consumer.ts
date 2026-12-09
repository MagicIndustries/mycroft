import { defineConsumer } from '@hodor/core';
import { jobs } from '#jobs';

// The queue's processing half: afterListen (serving never waits on it), and
// only in processes whose HODOR_CONSUMERS selects 'jobs-worker'. With the
// inline backend this is a no-op — jobs already run at the enqueue site.

export const jobsWorker = defineConsumer({
  name: 'jobs-worker',
  describe:
    'Drains the job queue. Nothing else runs queued work, so a deployment without it declares every job and runs none.',
  phase: 'afterListen',
  start: (context) => jobs.startWorker(context),
  stop: () => jobs.close(),
});
