import type { QuestionAnswer } from '@app/shared/operatorQuestion/question.js';
import { plansService } from '../threads/plans.service.js';
// Takes the first line of a thread that holds a list of work (registers itself).
import '../threads/intake.service.js';
// Mycroft's core reads the lines of the threads it speaks for (registers itself).
import { coreService } from '../core/core.service.js';
// The done gate holds finished work until it is delivered (registers itself).
import '../threads/delivery.service.js';
import { questionsService } from '../questions/questions.service.js';
import type { Actor } from '@hodor/core';
import type {
  KeptSettle,
  NoticeSettle,
  ThreadSay,
  ThreadSuggest,
  FileOpen,
} from '@app/shared/thread/threadConsole.js';
import { threadNudgesService } from '../threads/threadNudges.service.js';
import { threadTreeService } from '../threads/threadTree.service.js';
import { threadsService } from '../threads/threads.service.js';
import { threadControllerBase as base } from './thread.controller.base.js';
import { outputsService } from '../threads/outputs.service.js';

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
  plan: (threadId: number) => plansService.forThread(threadId),
  core: (threadId: number) => coreService.view(threadId),
  outputs: (threadId: number) => outputsService.forThread(threadId),
  file: (path: string, threadId: number | null) => outputsService.file(path, threadId),
  openFile: (input: FileOpen) =>
    outputsService.open(input.path, input.thread_id ?? null, input.reveal ?? false),
  settleKept: (input: KeptSettle, actor: Actor) => threadsService.settleKept(input, actor),
  settleNotice: (input: NoticeSettle, actor: Actor) => threadsService.settleNotice(input, actor),
  tree: (actor: Actor) => threadTreeService.tree(actor),
  answerQuestion: (id: number, input: QuestionAnswer, actor: Actor) =>
    questionsService.answer(id, input, actor),
  treeCommands: (node: string) => threadTreeService.commands(node),
};
