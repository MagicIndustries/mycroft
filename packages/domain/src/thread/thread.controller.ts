import type { Actor } from '@hodor/core';
import type { ThreadSay } from '@app/shared/thread/threadConsole.js';
import { threadsService } from '../threads/threads.service.js';
import { threadControllerBase as base } from './thread.controller.base.js';

// The orchestration tier (owned forever): workflows composing services live
// here — routers, consumers, jobs and CLIs all call the controller. Override
// base methods by redefining them (base.method() delegates).

export const threadController = {
  ...base,
  // -- custom workflows below --
  overview: (actor: Actor) => threadsService.overview(actor),
  transcript: (threadId: number | undefined, actor: Actor) =>
    threadsService.transcript(threadId, actor),
  say: (input: ThreadSay, actor: Actor) => threadsService.say(input, actor),
};
