import { limitsService } from '../limits/limits.service.js';
import { operatorQuestionService } from '../operatorQuestion/operatorQuestion.service.js';
import { threadService } from '../thread/thread.service.js';
import { workItemService } from '../workItem/workItem.service.js';
import { coreService } from './core.service.js';
import { coreDeliverService } from './deliver.service.js';
import { corePlanService } from './plan.service.js';
import { type StalledFacts, stalledItems } from './stalled.js';
import { workService } from './work.service.js';

// Making the record enough to carry on from. What a thread Mycroft's core
// speaks for has in hand lives in the server's memory: the turns queued for
// each thread, the passes over its plan, the starts in hand. A restart loses
// all of it. Everything here reads the record alone and sets going again
// whatever the record shows was left standing, so it is run when the server
// starts (recover.consumer.ts) and by the stalled check every minute
// (stalled.job.ts), which also catches what was missed at the time for any
// other reason (a process killed outright).
//
// - A line the operator typed, a piece's result, or a message a worker sent
//   to Mycroft, that got no turn of the core is picked up (core.service's
//   recover()).
// - Work that stands still for no reason on record is moved: an item that
//   waits with room to start is started, and one recorded as under way whose
//   worker is gone is started again from its order, once; a second loss makes
//   it a problem, and the core tells the operator (core.service's lost()).
// - Plans are looked at again: a step that became ready with nobody there to
//   start it is started, and one that failed is asked about.
// - Finished work that nothing is delivering is taken through the done gate,
//   and a thread that became ready with nobody there is handed over
//   (deliver.service's unstall()).
//
// What decides whether a thread has stalled is stalled.ts; this gathers the
// facts and acts.

export interface Recovered {
  /** Pieces of work still to start or under way when the check began. */
  unfinished: number;
  started: number;
  restarted: number;
  problems: number;
  delivering: number;
  /** Results and lines that had no turn of the core, picked up now. */
  packets: number;
  pieces: number;
  lines: number;
  /** Messages sessions sent to Mycroft that were stored and never dealt with, dealt with now. */
  messages: number;
}

// One check at a time: the one at boot and the first scheduled one can meet.
let running: Promise<Recovered> | null = null;

async function check(): Promise<Recovered> {
  // First what arrived and was never answered: a result taken in now may
  // settle a piece the rest of the check would otherwise take for lost.
  const picked = await coreService.recover();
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
      first?.workThread_id == null ? undefined : await threadService.findById(first.workThread_id);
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
  return { unfinished: unfinished.length, started, restarted, problems, delivering, ...picked };
}

export const coreRecoverService = {
  /** Look at every thread the core speaks for, and set going again whatever the record shows was left standing. */
  check(): Promise<Recovered> {
    running ??= check().finally(() => {
      running = null;
    });
    return running;
  },
};

/** What a check did, in a line, for the record of the run. */
export const recoveredText = (r: Recovered): string =>
  `${r.unfinished} piece(s) of work unfinished; ${r.started} started that waited with room; ${r.restarted} started again after their worker was lost; ${r.problems} called a problem; ${r.delivering} repo(s) of finished work taken to be delivered; ${r.packets + r.pieces} result(s), ${r.lines} line(s) and ${r.messages} message(s) from workers that had no turn picked up`;
