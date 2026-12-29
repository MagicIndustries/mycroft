import { defineConsumer } from '@hodor/core';
import { coreRecoverService, recoveredText } from './recover.service.js';

// When the server starts, the record is read once and whatever a restart left
// standing in a thread Mycroft's core speaks for is set going again: a line
// the operator typed that was never read, a message from a worker that was
// stored and never read, a result that was never told, a piece whose worker
// is gone, a plan step nobody started, finished work
// nobody delivered (recover.service.ts). The stalled check does the same
// every minute; this is so the operator does not wait that minute after a
// restart. After the server listens, so serving never waits on it.

export const coreRecover = defineConsumer({
  name: 'core-recover',
  describe:
    'At boot, picks up what a restart left standing in threads Mycroft’s core speaks for: unread lines, untold results, lost workers, plan steps and undelivered work.',
  phase: 'afterListen',
  start: async ({ log }) => {
    if (process.env['MYCROFT_CORE'] !== '1') return;
    const came = await coreRecoverService.check();
    log.info(came, `core: after the restart, ${recoveredText(came)}`);
  },
});
