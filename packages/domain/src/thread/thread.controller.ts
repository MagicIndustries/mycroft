import type { Actor } from '@hodor/core';
import type { KeptSettle, ThreadSay, ThreadSuggest } from '@app/shared/thread/threadConsole.js';
import { threadNudgesService } from '../threads/threadNudges.service.js';
import { threadTreeService } from '../threads/threadTree.service.js';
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
  suggest: (input: ThreadSuggest, actor: Actor) => threadNudgesService.suggest(input, actor),
  takeNudge: (id: number, actor: Actor) => threadNudgesService.take(id, actor),
  dropNudge: (id: number, actor: Actor) => threadNudgesService.drop(id, actor),
  arrange: (pinned: number[], actor: Actor) => threadsService.arrange(pinned, actor),
  seen: (ids: number[], actor: Actor) => threadsService.seen(ids, actor),
  kept: () => threadsService.kept(),
  settleKept: (input: KeptSettle, actor: Actor) => threadsService.settleKept(input, actor),
  tree: (actor: Actor) => threadTreeService.tree(actor),
  treeCommands: (node: string) => threadTreeService.commands(node),
};
