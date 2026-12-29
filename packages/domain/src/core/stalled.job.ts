import { defineJob } from '@hodor/core';
import { limitsService } from '../limits/limits.service.js';
import { operatorQuestionService } from '../operatorQuestion/operatorQuestion.service.js';
import { threadService } from '../thread/thread.service.js';
import { workItemService } from '../workItem/workItem.service.js';
import { corePlanService } from './plan.service.js';
import { coreService } from './core.service.js';
import { coreDeliverService } from './deliver.service.js';
import { type StalledFacts, stalledItems } from './stalled.js';
import { workService } from './work.service.js';

// The stalled check for threads Mycroft's core speaks for. Work that stands
// still for no reason on record is moved: an item that waits with room to
// start is started, and one recorded as under way whose worker is gone is
// started again from its order, once. A second loss makes it a problem, and
// the core tells the operator (core.service's lost()). Finished work that
// nothing is delivering is taken through the done gate (deliver.service's
// unstall()). What decides whether a thread has stalled is stalled.ts; this
// gathers the facts and acts.
//
// A worker's ending is usually heard at once, over its own hooks. This is for
// the ones that are not: a process killed outright, a server that was down.

// PLACEHOLDER, not measured: how often the check runs. It only has to catch
// what was missed at the time; replace it from how long a dead worker is
// tolerable to the operator against what a listing of sessions costs.
const EVERY_MS = 60_000;

export const coreStalledJob = defineJob<Record<string, never>>({
  name: 'sync.core-stalled',
  attempts: 1,
  schedule: { every: EVERY_MS, payload: {} },
  async handler(_payload, ctx) {
    const unfinished = await workItemService.findUnfinished();
    let started = 0;
    let restarted = 0;
    let problems = 0;
    for (const threadId of new Set(unfinished.map((i) => i.thread_id))) {
      const thread = await threadService.findById(threadId);
      if (!thread) continue;
      const mine = unfinished.filter((i) => i.thread_id === threadId);
      const first = mine.find((i) => i.workThread_id !== null);
      const place =
        first?.workThread_id == null
          ? undefined
          : await threadService.findById(first.workThread_id);
      const facts: StalledFacts = {
        closed: thread.closedAt !== null,
        openQuestion: (await operatorQuestionService.findOpenForThread(threadId)).length > 0,
        // Whether a new worker would be held right now, by the limits the operator keeps.
        noRoom:
          mine.some((i) => i.state === 'waiting') && place
            ? (await limitsService.forStart(place)) !== null
            : false,
        items: [],
      };
      for (const item of mine)
        facts.items.push({
          id: item.id,
          state: item.state,
          workerAlive: item.state === 'working' ? await workService.alive(item) : false,
          starting: workService.isStarting(item.id),
        });
      for (const stalled of stalledItems(facts)) {
        if (stalled.why === 'unstarted') {
          void workService.launch(stalled.id);
          started += 1;
          continue;
        }
        const came = await coreService.lost(stalled.id);
        if (came === 'restarted') restarted += 1;
        if (came === 'problem') problems += 1;
      }
    }
    // A plan stalls too: a step that became ready with nobody there to start
    // it (the server was restarted) is started now.
    await corePlanService.advanceAll();
    // Finished work stalls too: commits in a repo that nothing is delivering.
    // Every open thread the core speaks for is looked at, whether or not it
    // has work still to do, and each repo it changed by itself.
    let delivering = 0;
    for (const thread of await threadService.findOpenCore())
      delivering += (
        await coreDeliverService.unstall(thread).catch((error) => {
          console.error('core could not check a thread for undelivered work', thread.id, error);
          return [];
        })
      ).length;
    ctx.run.note(
      `${unfinished.length} piece(s) of work unfinished; ${started} started that waited with room; ${restarted} started again after their worker was lost; ${problems} called a problem; ${delivering} repo(s) of finished work taken to be delivered`,
    );
  },
});
