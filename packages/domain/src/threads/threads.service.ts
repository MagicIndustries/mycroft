import { operatorQuestionService } from '../operatorQuestion/operatorQuestion.service.js';
import { busMessageService } from '../busMessage/busMessage.service.js';
import { routesService } from '../messaging/routes.service.js';
import { shownIn } from '../messaging/routes.js';
import { questionView } from '../questions/view.js';
import { hostname } from 'node:os';
import { basename, join } from 'node:path';
import { createSystemActor, type Actor } from '@hodor/core';
import {
  SESSION_MODEL_AUTO,
  SESSION_MODEL_DEFAULT,
} from '@app/shared/agentSession/agentSession.constants.js';
import { DELIVERY_SAID as DELIVERY } from '@app/shared/bridge/bridge.constants.js';
import { asTyped, parseLine } from '@app/shared/thread/line.js';
import type { ThreadRelation, ThreadSplitBy } from '@app/shared/thread/thread.constants.js';
import type {
  ThreadCard,
  ThreadNudgeView,
  KeptItem,
  KeptSettle,
  NoticeSettle,
  ThreadSaid,
  ThreadSay,
  ThreadsOverview,
  ThreadTranscript,
  TranscriptItem,
} from '@app/shared/thread/threadConsole.js';
import {
  AGENT_PURPOSE,
  type AgentPurpose,
} from '@app/shared/agentSession/agentSession.constants.js';
import { PURPOSE_MEANS, readPurpose, repoRule } from '@app/shared/agentSession/purpose.js';
import { isWaitingForRoom, WAITING_FOR_ROOM } from '../limits/limits.js';
import { loadService } from '../node/load.service.js';
import { coreTurnService } from '../coreTurn/coreTurn.service.js';
import { workItemService } from '../workItem/workItem.service.js';
import { needsList } from '../console/needsList.js';
import { noticeService } from '../notice/notice.service.js';
import { ownCallService } from '../ownCall/ownCall.service.js';
import { forThread } from '../ownCall/context.js';
import { NO_TOKENS } from '@app/shared/agentSession/tokenUse.js';
import { capacityLines } from '@app/shared/thread/capacityLines.js';
import { limitsService } from '../limits/limits.service.js';
import { webUrlOf } from '@app/shared/gitLinks.js';
import { repoService } from '../repo/repo.service.js';
import { quotaService } from '../quota/quota.service.js';
import { workLimitService } from '../workLimit/workLimit.service.js';
import type { Thread as ThreadRow } from '@app/shared/thread/thread.schemas.js';
import type { ThreadEntry as ThreadEntryRow } from '@app/shared/threadEntry/threadEntry.schemas.js';
import type { ThreadNudge as ThreadNudgeRow } from '@app/shared/threadNudge/threadNudge.schemas.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { bridgeService, JOB_EVENTS } from '../bridge/bridge.service.js';
import { consoleService } from '../console/console.service.js';
import {
  deleteTree,
  endSessions,
  overtaken,
  resume,
  stoppedText,
  stopTree,
  treeOf,
} from './halt.js';
import { machineService } from '../machine/machine.service.js';
import { sessionEventService } from '../sessionEvent/sessionEvent.service.js';
import { readCommand } from './commands.js';
import { helpersService } from './helpers.service.js';
import { roomNoticeService } from './roomNotice.service.js';
import { modelOptionService } from '../modelOption/modelOption.service.js';
import { projectService } from '../project/project.service.js';
import { namedProject } from './namedProject.js';
import { projectFolderService } from '../projectFolder/projectFolder.service.js';
import { projectLinksService } from '../projectLinks/projectLinks.service.js';
import { threadService } from '../thread/thread.service.js';
import { deliveryService } from '../delivery/delivery.service.js';
import { deploymentsService } from '../deploy/deployments.service.js';
import { deploymentService } from '../deployment/deployment.service.js';
import { planService } from '../plan/plan.service.js';
import { planStepService } from '../planStep/planStep.service.js';
import { resultPacketService } from '../resultPacket/resultPacket.service.js';
import type { Delivery } from '@app/shared/delivery/delivery.schemas.js';
import type { PacketDetails } from '@app/shared/resultPacket/resultPacket.schemas.js';
import { deliveredLine } from './doneGate.js';
import { packetText, standingResult } from './packets.js';
import { threadEntryService } from '../threadEntry/threadEntry.service.js';
import { threadNudgeService } from '../threadNudge/threadNudge.service.js';
import { orchestratorActionService } from '../orchestratorAction/orchestratorAction.service.js';
import { noteOwn, own } from '../orchestrator/own.js';
import {
  brief,
  closedPrompt,
  coreState,
  coreThreadState,
  finishedUnseen,
  firstTitle,
  matchByName,
  reportBack,
  sessionName,
  stuckMail,
  threadState,
} from './state.js';
import { headlineLink, headlineOf } from '@app/shared/thread/headline.js';
import { voiceOf } from '@app/shared/thread/transcriptVoice.js';
import { decisionService } from '../decision/decision.service.js';
import { conflictsService } from './conflicts.service.js';
import { mergeRelayService } from './mergeRelay.service.js';
import { tellThread } from './tell.js';
import { fromReply } from '../handover/handover.service.js';
import { decisionsAround } from '../questions/settled.js';
import { readLine } from './frontDesk.js';
import {
  type AnsweredQuestion,
  alreadyAnswered,
  looksLikeAnswers,
  type OpenQuestion,
  routeTyped,
} from './typedAnswer.js';
import { lineAnswers } from '../questions/follow.js';
import { jobLeftRunning } from '../bridge/listed.js';
import { asksForStatus, type StandingPiece, standingText } from './standing.js';
import { replaceService } from './replace.service.js';
import { CARRIED, splitBackground } from './splitBackground.js';
import { titleThread } from './titler.js';
import { closes, isNo, isYes, readGeneralLine, type GeneralAnswer } from './generalLine.js';
import { isUntrusted, prepareWorkspace, trustAdvice } from './workspace.js';
import { branchLine, readBranchWork } from './branchWork.js';
import { threadWorktreeRepository } from '../threadWorktree/threadWorktree.repository.js';

// Threads: the unit the operator works in.
//
// A thread is one line of their thought, something they are doing or keeping
// up. Everything is typed at one prompt line. A line typed with a thread in
// focus is for that thread; a line typed with none in focus starts a new one.
// Mycroft names the thread, works out which project it belongs to, and starts
// or prompts the sessions that do the work. The operator never starts a session
// by hand, and a thread's state is read off its sessions, never set.
//
// What starts work, in full: a prompt. A note is filed and a /later line is
// queued; neither starts anything until the operator sends it on.
//
// A thread can split out of another when the work in it turns into something
// else. The new thread records the one it came from, the words that caused the
// split, and whether its parent waits on it (`blocking`) or only gave rise to
// it (`aside`). Its session is told where it came from; a parent that waits is
// told the work moved, and is sent the result when the split thread is closed.

// The framework's own list ceiling (generated queries stop at 200), not a
// figure tuned for threads; older ones need paging, which this does not do yet.
const RECENT = 200;

// PLACEHOLDER, not measured: how many of a thread's latest prompts are read to
// name it again. Replace it from whether the names it gives fit.
const RETITLE_PROMPTS = 3;

// PLACEHOLDER, not measured: how many earlier lines on the general line Mycroft
// is shown when it reads a new one, so "that thread" and "try again" can be
// understood. Replace it from how often it has to ask which thread is meant.
const GENERAL_EARLIER = 6;

// Lines Mycroft worked out from something typed to it that would close a
// thread, kept until the operator's next line there: a yes lets them go ahead,
// anything else drops them. Held in this process only, by operator.
const held = new Map<number, string[]>();

// Prompts being handed to a session by this process right now, by entry id.
// Held here because the hand-over runs in this process: one that was under way
// when the server stopped is gone, and its entry then shows as not handed over.
const launching = new Set<number>();
// Lines Mycroft is still reading (routing, the front desk) before any launch.
const handling = new Set<number>();

/**
 * A risk check that let an action through without the operator: an allowed
 * verdict decided by the analyzer, an agent or tests. Older checks carry no
 * detail, so their summary is read: it says "Let through" and who decided.
 */
function routineCheck(action: { kind: string; failed: boolean; summary: string; detail: unknown }) {
  if (action.kind !== 'risk_check' || action.failed) return false;
  const detail = action.detail as { verdict?: string; decided_by?: string | null } | null;
  if (detail?.verdict) return detail.verdict === 'allowed' && detail.decided_by !== 'operator';
  return action.summary.startsWith('Let through') && !action.summary.includes(', by you:');
}

const NOT_HANDED = 'It was not handed to a session. Say /go to send it.';

// Machines are not users: what Mycroft closes by itself is the System user's write.
let system: Actor | null = null;
async function systemActorOf(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

/** The ids of the earlier prompts a suggestion would carry to the new thread. */
export const carriedIds = (nudge: Pick<ThreadNudgeRow, 'carried'>): number[] =>
  Array.isArray(nudge.carried) ? nudge.carried.filter((n): n is number => Number.isInteger(n)) : [];

export const nudgeView = (nudge: ThreadNudgeRow): ThreadNudgeView => ({
  id: nudge.id,
  kind: nudge.kind,
  source: nudge.source,
  title: nudge.title,
  relation: nudge.relation,
  reason: nudge.reason,
  carries: carriedIds(nudge).length,
});

// Sessions with no machine recorded run where this server runs.
const HERE = hostname().replace(/\.local$/, '');

const said = (did: ThreadSaid['did'], thread_id: number | null, message: string): ThreadSaid => ({
  did,
  thread_id,
  message,
});

const latest = (...dates: (Date | null)[]) =>
  new Date(Math.max(...dates.map((d) => d?.getTime() ?? 0)));

export async function cards(rows: ThreadRow[], actor: Actor): Promise<ThreadCard[]> {
  const ids = rows.map((r) => r.id);
  const [sessions, entries, board, projects, nudges, conflicts, linked, asked] = await Promise.all([
    agentSessionService.findForThreads(ids),
    threadEntryService.findForThreads(ids),
    consoleService.board(actor),
    projectService.findAll(),
    threadNudgeService.findPending(ids),
    conflictsService.views(ids),
    projectLinksService.forThreads(ids),
    operatorQuestionService.findOpen(),
  ]);
  // The work items of the threads Mycroft's core speaks for: their state is
  // what those threads show (state.ts, coreState).
  const coreIds = rows.filter((r) => r.core).map((r) => r.id);
  const workItems = await workItemService.findForThreads(coreIds);
  // And their finished work on its way to delivered: held by Mycroft, so at work.
  const delivering = new Set(
    (await deliveryService.findForThreads(coreIds))
      .filter((d) => d.stage !== 'delivered' && d.stage !== 'stuck')
      .map((d) => d.thread_id),
  );
  const ownUse = new Map(
    (await ownCallService.useByThread(ids)).map(({ thread_id, ...use }) => [thread_id, use]),
  );
  const machineName = new Map<number, string>();
  for (const id of new Set(sessions.flatMap((s) => (s.machine_id === null ? [] : [s.machine_id]))))
    machineName.set(id, (await machineService.findById(id))?.name ?? `machine ${id}`);
  const commandNow = new Map(
    (
      await sessionEventService.findLatestCommands(
        sessions.filter((s) => s.state === 'working').map((s) => s.id),
      )
    ).map((e) => [e.session_id, readCommand(e)]),
  );
  const projectName = new Map(projects.map((p) => [p.id, p.name]));
  const repos = await repoService.findAll();
  // The sessions that others sit under, or that split a thread out: usually
  // of another thread, so not among the ones read above.
  const titleOf = new Map(sessions.map((s) => [s.id, s.title]));
  for (const id of new Set([
    ...sessions.flatMap((s) => (s.parent_session_id === null ? [] : [s.parent_session_id])),
    ...rows.flatMap((r) => (r.origin_session_id === null ? [] : [r.origin_session_id])),
  ]))
    if (!titleOf.has(id)) {
      const other = await agentSessionService.findById(id);
      if (other) titleOf.set(id, other.title);
    }
  // Mail still waiting to reach the listed threads' sessions.
  const mailFor = await busMessageService.findQueuedForSessions(sessions.map((s) => s.id));
  // The titles of the threads they came from, for what typing in a closed one does.
  const titleOfThread = new Map(rows.map((r) => [r.id, r.title]));
  for (const id of new Set(rows.flatMap((r) => (r.parent_id === null ? [] : [r.parent_id]))))
    if (!titleOfThread.has(id)) {
      const parent = await threadService.findById(id);
      if (parent) titleOfThread.set(id, parent.title);
    }
  // Deployments for these threads that are not over.
  const deploying = new Map<
    number,
    { id: number; project: string; environment: string; state: string; url: string | null }
  >();
  for (const op of await deploymentsService.operations(new Date()))
    if (op.thread_id !== null && !deploying.has(op.thread_id))
      deploying.set(op.thread_id, {
        id: op.id,
        project: op.project,
        environment: op.environment,
        state: op.state,
        url: op.url,
      });
  // Threads whose session finished a turn but left a job running.
  const waitingOn = new Map<number, { job: string; said: string | null }>();
  for (const s of sessions) {
    if (s.state !== 'idle' || s.thread_id === null) continue;
    const job = jobLeftRunning(await sessionEventService.findLatestForSession(s.id, JOB_EVENTS));
    if (job)
      waitingOn.set(s.thread_id, {
        job: job.command.length > 100 ? `${job.command.slice(0, 99)}…` : job.command,
        said: s.lastMessage ? brief(s.lastMessage) : null,
      });
  }
  const now = new Date();
  return rows.map((row) => {
    // Every session it has had, ended and archived ones too: a finished
    // thread still says what model and node did its work.
    const mine = sessions.filter((s) => s.thread_id === row.id);
    const workers = mine.map((s) => ({
      session_id: s.id,
      title: s.title,
      state: s.state,
      needs: s.needs,
      needsNote: s.needsNote,
      line: s.note ?? s.task,
      cwd: s.cwd,
      tokens: {
        input: s.tokensInput,
        cacheWrite: s.tokensCacheWrite,
        cacheRead: s.tokensCacheRead,
        output: s.tokensOutput,
        calls: s.modelCalls,
      },
      // What it said it runs on, when it has said; else what was asked for.
      model: s.modelSeen ?? s.model,
      effort: s.effort,
      permissionMode: s.permissionMode,
      purpose: s.purpose,
      startedBy: s.startedBy,
      parent: s.parent_session_id === null ? null : (titleOf.get(s.parent_session_id) ?? null),
      node: (s.machine_id !== null ? machineName.get(s.machine_id) : null) ?? HERE,
      // What it is running right now: only while it works, and only from a
      // model or harness that reports its tool calls.
      command:
        s.state === 'working'
          ? ((c) => (c ? `${c.name} ${c.summary}`.trim() : null))(commandNow.get(s.id))
          : null,
    }));
    const links = linked
      .filter((l) => l.thread_id === row.id)
      .flatMap((l) => {
        const project = projects.find((p) => p.id === l.project_id);
        return project
          ? [
              {
                project_id: project.id,
                name: project.name,
                kind: project.kind,
                how: l.how,
                parent_id: project.parent_id,
              },
            ]
          : [];
      });
    const sessionIds = new Set(mine.map((s) => s.id));
    // A thread the core speaks for stands as its work items do.
    const pieces = workItems.filter((i) => i.thread_id === row.id);
    // Its pieces are worked in threads of their own, which no list shows, so a
    // worker blocked on a permission, or asking for a secret, is shown here,
    // in the thread it works for (thread 720, 2027-01-02: five requests for a
    // secret nobody could see). Only those: a worker's question or failure
    // reaches the operator through its piece.
    const workerIds = new Set(pieces.flatMap((i) => (i.session_id === null ? [] : [i.session_id])));
    const needs = board.needs.filter(
      (n) =>
        sessionIds.has(n.session_id) ||
        ((n.class === 'blocked' || n.access_id !== null) && workerIds.has(n.session_id)),
    );
    const typed = entries.filter((e) => e.thread_id === row.id);
    const waiting = typed.filter((e) => e.kind === 'prompt' && e.doneAt === null);
    const inHand = (id: number) => launching.has(id) || handling.has(id);
    const starting = waiting.some((e) => inHand(e.id));
    const stuck = waiting.find((e) => !inHand(e.id));
    // Held on a prompt that could not be handed on, or on something Mycroft
    // itself wants looked at here.
    // Only the thread that asked is held by its question. The thread it serves
    // shows the card too, but is not a second thing needing the operator: one
    // question in thread 194 counted twice under its project (2026-12-26). The
    // list still lifts the parent, since a tree ranks by its most pressing thread.
    const question = asked.find((q) => q.thread_id === row.id);
    const letters = mailFor.filter(
      (m) => m.toSession_id !== null && sessionIds.has(m.toSession_id),
    );
    const oldest = letters[0];
    const to = oldest ? mine.find((s) => s.id === oldest.toSession_id) : undefined;
    const lost = stuckMail(
      oldest ? { since: oldest.createdAt } : null,
      to ? { state: to.state, since: to.stateSince } : null,
      now,
    );
    // Where it waits, as the operator was told when the latest line was sent.
    const told = typed.findLast((e) => e.kind === 'prompt' && e.session_id === to?.id)?.outcome;
    const mail = oldest
      ? {
          count: letters.length,
          since: oldest.createdAt,
          why: told ?? null,
          lost: lost !== null,
        }
      : null;
    const core = row.core
      ? coreState({
          closedAt: row.closedAt,
          items: pieces,
          questions: question ? 1 : 0,
          delivering: delivering.has(row.id),
          permissions: needs.filter((n) => n.class === 'blocked' || n.access_id !== null).length,
        })
      : undefined;
    const asks = pieces.find((i) => i.state === 'needs_operator');
    const blocked = stuck
      ? (stuck.outcome ?? NOT_HANDED)
      : (row.attention ??
        lost ??
        (question
          ? `Asks you: ${firstTitle(question.question)}`
          : asks
            ? // In a thread the core speaks for, the whole of what the piece
              // stopped on is shown, as Mycroft putting it to the operator.
              row.core
              ? `"${asks.title}" has stopped on something only you can settle${asks.note ? `:\n\n${asks.note}` : '.'}`
              : `Asks you: ${firstTitle(asks.note ?? asks.title)}`
            : null));
    // Held only for want of room: it starts by itself, and wants nothing of the operator.
    const waitingForRoom = stuck ? isWaitingForRoom(stuck.outcome) : false;
    const activeAt = latest(
      row.lastActivityAt,
      ...mine.flatMap((s) => [s.lastSeenAt, s.stateSince]),
    );
    const card = {
      ...row,
      project: row.project_id === null ? null : (projectName.get(row.project_id) ?? null),
      workers,
      ownTokens: ownUse.get(row.id) ?? NO_TOKENS,
      needs,
      queued: typed.filter((e) => e.kind === 'later' && e.doneAt === null).length,
      mail,
      parentTitle: row.parent_id === null ? null : (titleOfThread.get(row.parent_id) ?? null),
      blocked,
      activeAt,
      nudge: ((n) => (n ? nudgeView(n) : null))(nudges.find((n) => n.thread_id === row.id)),
      conflicts: conflicts.filter((c) => c.thread_id === row.id || c.otherThread_id === row.id),
      links,
      headline: headlineOf(links),
      headlineWithin: ((top) =>
        top?.parent_id == null ? null : (projectName.get(top.parent_id) ?? null))(
        headlineLink(links),
      ),
      repoUrl: ((webs) => (webs.length === 1 ? (webs[0] ?? null) : null))([
        ...new Set(
          repos
            .filter(
              (x) =>
                links.some((l) => l.project_id === x.project_id) || x.project_id === row.project_id,
            )
            .flatMap((x) => webUrlOf(x.remoteUrl) ?? []),
        ),
      ]),
      originSession:
        row.origin_session_id === null ? null : (titleOf.get(row.origin_session_id) ?? null),
      waitingOn: waitingOn.get(row.id) ?? null,
      deploying: deploying.get(row.id) ?? null,
      ...(core
        ? { coreState: core, underWay: pieces.filter((i) => i.state === 'working').length }
        : {}),
      // One of Mycroft's own threads only records; it is never waiting or stale.
      state:
        row.owner === 'mycroft'
          ? ('idle' as const)
          : core
            ? // The core's thread: from its work items, never from sessions.
              coreThreadState(core, pieces, row.closedAt)
            : row.kind === 'helper'
              ? // A helper has no session to read a state from: it is at work until it stops.
                row.closedAt
                ? ('done' as const)
                : ('running' as const)
              : threadState(
                  {
                    closedAt: row.closedAt,
                    standing: row.standing,
                    activeAt,
                    workers,
                    needs: needs.length,
                    starting,
                    // Only a question, or something Mycroft asked to be looked at,
                    // is the operator's; a line not handed over or a message lost
                    // is Mycroft's own trouble.
                    blocked: !stuck && !lost && blocked !== null,
                    trouble: (stuck !== undefined && !waitingForRoom) || lost !== null,
                    waiting: waitingForRoom,
                    prompted: typed.some((e) => e.kind === 'prompt'),
                  },
                  now,
                ),
    };
    return { ...card, unseen: finishedUnseen(card) };
  });
}

/** Note that the thread was touched, and tell open consoles. */
async function touch(threadId: number | null, actor: Actor): Promise<void> {
  if (threadId !== null)
    await threadService.update(threadId, { lastActivityAt: new Date() }, actor);
  await threadService.announce(threadId ?? 0);
}

// Said to a session with each line the operator types to it, so the operator
// hears at once, in the session's own words, what is being done about it (the
// operator's report, 2026-12-27: a line in thread 191 was worked on with
// nothing to say it had been heard or what was happening).
const HEARD =
  '(From the operator. Before anything else, say in a few words what you will do about this with note_progress, so they know it was heard.)';

/**
 * The job a session left running in the background, as its command, cut
 * short: the newest shell call it started with run_in_background. A guess
 * when it started several; null when none is on record.
 */
async function backgroundJobOf(sessionId: number): Promise<string | null> {
  for (const call of await sessionEventService.findCommands(sessionId, '', RECENT)) {
    const input = (call.payload as Record<string, unknown> | null)?.['tool_input'] as
      | Record<string, unknown>
      | undefined;
    if (input?.['run_in_background'] !== true || typeof input['command'] !== 'string') continue;
    const command = input['command'].replace(/^cd [^;&]+[;&]+\s*/, '').trim();
    return `\`${command.length > 80 ? `${command.slice(0, 79)}…` : command}\``;
  }
  return null;
}

/** Stop what a session is doing and start it again on a line, or on what waits for it. */
async function interruptSession(
  sessionId: number,
  entry: ThreadEntryRow | null,
  text: string | null,
  actor: Actor,
  said = '',
): Promise<{ how: Awaited<ReturnType<typeof bridgeService.interrupt>>; outcome: string }> {
  // His line may answer questions this session's chain is waiting on.
  const session = text ? await agentSessionService.findById(sessionId) : undefined;
  const took = text && session ? await lineAnswers(session, text, actor).catch(() => null) : null;
  const how = await bridgeService.interrupt(
    sessionId,
    actor,
    text ? [text, ...(took?.toSession ? ['', took.toSession] : []), '', HEARD].join('\n') : null,
  );
  if (took?.toOperator) said = said ? `${said}\n\n${took.toOperator}` : took.toOperator;
  const outcome = {
    restarted: text
      ? 'I stopped what its session was doing and started it again on this.'
      : 'I stopped what its session was doing and started it again on what was waiting for it.',
    stopped:
      'I stopped what its session was doing. It picks up from its own conversation with your next line.',
    not_ours:
      'Its session runs in a terminal, so it cannot be stopped from here. Your line goes in with the next prompt typed there.',
    gone: 'Its session had already ended.',
    failed:
      'I stopped its session, but it did not start again. What was waiting is kept for its next turn: say anything here to try again.',
  }[how];
  if (entry)
    await threadEntryService.update(
      entry.id,
      {
        outcome: said ? `${said}\n\n${outcome}` : outcome,
        doneAt: new Date(),
        session_id: sessionId,
      },
      actor,
    );
  return { how, outcome };
}

/**
 * A line for a thread whose session is busy: Mycroft reads it first, says
 * something back at once, and answers it, passes it on, interrupts the
 * session with it, or starts it as its own thread (frontDesk.ts). Returns
 * what to tell the operator; null when the session was not busy and the line
 * simply went in, as it does.
 */
async function viaDesk(
  thread: ThreadRow,
  entry: ThreadEntryRow,
  actor: Actor,
  open: OpenQuestion[],
): Promise<string | null> {
  const sessions = await agentSessionService.findForThreads([thread.id]);
  const live = [...sessions].reverse().find((x) => x.state !== 'ended' || x.asleep);
  if (live?.state !== 'working') {
    void launch(thread, entry, actor);
    return null;
  }
  const [card] = await cards([thread], actor).catch(() => []);
  const worker = card?.workers.find((w) => w.state === 'working');
  const call = await readLine({
    line: entry.body,
    thread: thread.title,
    doing: worker?.command ?? null,
    task: worker?.line ?? null,
    standing: await standingOf(thread, open, actor).catch(() => ''),
    decisions: (await decisionsAround(thread.id).catch(() => [])).map((d) => ({
      question: d.question,
      answer: d.answer,
    })),
  }).catch(() => null);
  if (!call) {
    void launch(thread, entry, actor);
    return null;
  }
  if (call.route === 'answer') {
    await threadEntryService.update(entry.id, { outcome: call.reply, doneAt: new Date() }, actor);
    await touch(thread.id, actor);
    return call.reply;
  }
  if (call.route === 'interrupt') {
    const { outcome } = await interruptSession(live.id, entry, entry.body, actor, call.reply);
    await touch(thread.id, actor);
    return `${call.reply}\n\n${outcome}`;
  }
  if (call.route === 'parallel') {
    const child = await splitOff(
      thread,
      {
        relation: 'aside',
        by: 'operator',
        why: entry.body,
        title: call.title,
        prompt: entry.body,
        carried: [],
      },
      actor,
    );
    const out = `${call.reply}\n\nStarted as its own thread, "${child.title}", so it does not wait for this session.`;
    await threadEntryService.update(entry.id, { outcome: out, doneAt: new Date() }, actor);
    await touch(thread.id, actor);
    return out;
  }
  void launch(thread, entry, actor, false, call.reply);
  return call.reply;
}

/** "Passed to its session", with what it is busy with when that is on record. */
async function busyWith(thread: ThreadRow, actor: Actor): Promise<string> {
  const [card] = await cards([thread], actor).catch(() => []);
  const w = card?.workers.find((x) => x.state === 'working');
  const doing = w?.line ?? w?.command;
  if (!doing) return DELIVERY.working;
  const short = doing.length > 120 ? `${doing.slice(0, 119)}…` : doing;
  return DELIVERY.working.replace('It is busy,', `It is busy (${short}),`);
}

/**
 * Hand a prompt to the thread's session, starting one when it has none that is
 * still running. What happened is written on the entry; an entry left without
 * `doneAt` is one the operator still has to do something about.
 */
async function launch(
  thread: ThreadRow,
  entry: ThreadEntryRow,
  actor: Actor,
  // The operator said /go: start it whatever the limits say.
  anyway = false,
  // What Mycroft already said back to the line, kept ahead of what became of it.
  said = '',
): Promise<void> {
  launching.add(entry.id);
  const settle = (outcome: string, done: boolean, session_id: number | null = null) =>
    threadEntryService.update(
      entry.id,
      {
        outcome: said ? `${said}\n\n${outcome}` : outcome,
        doneAt: done ? new Date() : null,
        ...(session_id ? { session_id } : {}),
      },
      actor,
    );
  try {
    // Typed before the operator stopped this thread or one above it: dropped.
    if (await overtaken(thread, entry.createdAt)) {
      await settle('Dropped: you stopped the thread before it went on.', true);
      return;
    }
    const sessions = await agentSessionService.findForThreads([thread.id]);
    const live = [...sessions].reverse().find((s) => s.state !== 'ended' || s.asleep);
    // News of merges its session slept through goes with the prompt.
    const untold = await mergeRelayService.takeUntold(thread.id).catch(() => null);
    const news = untold
      ? ['', 'Mycroft: while this session was asleep:', ...untold.split('\n').map((l) => `- ${l}`)]
      : [];
    if (live) {
      // The open questions its chain owns that his line answers are marked
      // answered with it, and the session is told which (questions/follow.ts;
      // thread 226, 2026-12-28).
      const took = await lineAnswers(live, entry.body, actor).catch(() => null);
      if (took?.toOperator) said = said ? `${said}\n\n${took.toOperator}` : took.toOperator;
      // The operator is talking to the session now: a question it put in its
      // closing words is taken as answered by this, or asked afresh at the end
      // of the turn this starts, so its card is not left raised meanwhile.
      for (const q of await operatorQuestionService.findOpenForThread(thread.id))
        if (fromReply(q))
          await operatorQuestionService.update(
            q.id,
            { status: 'withdrawn', outcome: 'You wrote to its session instead.' },
            actor,
          );
      const sent = await bridgeService.sendFromOperator(
        live.id,
        [entry.body, ...(took?.toSession ? ['', took.toSession] : []), ...news, '', HEARD].join(
          '\n',
        ),
        actor,
      );
      if (sent) {
        const job = sent.how === 'background' ? await backgroundJobOf(live.id) : null;
        await settle(
          job
            ? `${DELIVERY.background.replace('a job it started in the background', `a job it started in the background (${job})`)}`
            : sent.how === 'working'
              ? await busyWith(thread, actor)
              : DELIVERY[sent.how],
          true,
          live.id,
        );
        return;
      }
    }
    // The first line of a thread the operator started may be a list of
    // separate pieces of work: intake lays it out as a plan Mycroft runs,
    // and no session starts for the thread itself.
    if (
      sessions.length === 0 &&
      thread.parent_id === null &&
      thread.owner === 'operator' &&
      thread.kind === 'work'
    ) {
      for (const take of firstLineHandlers) {
        const told = await take(thread, entry.body, actor).catch(() => null);
        if (told) {
          await settle(told, true);
          return;
        }
      }
    }
    // A new session is more work at once: it starts only within the limits
    // the operator keeps. Words to a session already there are never held.
    const held = anyway ? null : await limitsService.forStart(thread);
    if (held) {
      await settle('wait' in held ? held.wait : held.ask, false);
      // The thread it split out of may be waiting on it: that one says so,
      // where the operator is looking, and whether it needs them.
      if (thread.parent_id !== null)
        void noteOwn({
          kind: 'hold_work',
          thread_id: thread.parent_id,
          summary:
            'ask' in held
              ? `"${thread.title}", split out of this thread, has not started and needs you: ${held.ask.replace(/ Say \/go to carry on anyway\.$/, '')} Say /go in "${thread.title}" to start it anyway.`
              : `"${thread.title}", split out of this thread, is waiting for room and starts by itself. ${held.wait.replace(/^Waiting for room: /, '')}`,
          detail: { child_id: thread.id, needs_you: 'ask' in held },
        });
      return;
    }
    // A thread whose earlier session has ended carries on in a new one, which
    // knows nothing of the old: it is told what the thread is and what was asked.
    const entries = await threadEntryService.findForThreads([thread.id]);
    // Nothing from before the operator's last /clear is carried over.
    const commandOf = (e: ThreadEntryRow) => parseLine(e.body).do;
    const cleared = entries.findLast((e) => e.kind === 'prompt' && commandOf(e) === 'clear');
    const earlier = entries.filter(
      (e) =>
        e.kind === 'prompt' &&
        e.id !== entry.id &&
        e.doneAt !== null &&
        commandOf(e) !== 'clear' &&
        commandOf(e) !== 'stop' &&
        (!cleared || e.id > cleared.id),
    );
    const briefs: string[] = [];
    for (const brief of briefHandlers) {
      const said = await brief(thread).catch(() => null);
      if (said) briefs.push(said);
    }
    // The thread works in a folder of its own. A project is optional: it only
    // says which repo to bring in to begin with.
    const [folder] =
      thread.project_id === null
        ? []
        : await projectFolderService.findForProject(thread.project_id);
    const name = sessionName(thread.id, thread.title, sessions.length);
    const place = await prepareWorkspace(
      thread.id,
      name.replace(/^t\d+-/, ''),
      folder?.path ?? null,
      thread.relation === 'blocking' ? thread.parent_id : null,
    );
    if (folder)
      void noteOwn({
        kind: 'bring_repo',
        thread_id: thread.id,
        summary:
          'error' in place
            ? `Could not bring ${basename(folder.path)} into the thread's folder: ${place.error}`
            : `Made the thread's folder ready with ${basename(folder.path)} in it`,
        failed: 'error' in place,
      });
    if ('error' in place) {
      await settle(`Could not make a worktree for this thread: ${place.error}`, false);
      return;
    }
    // Work in more than one repo is parcelled out: this thread holds the ask
    // and the whole of it, and each repo's part is a thread of its own.
    const across = thread.parent_id === null ? await projectLinksService.reposOf(thread.id) : [];
    // A thread that only hands its parts out is coordinating, where nobody
    // has said what it is for.
    let purpose = thread.purpose;
    if (across.length > 1 && purpose === null) {
      purpose = 'coordinate';
      await threadService.update(thread.id, { purpose }, actor);
    }
    const background = await splitBackground(thread, entries);
    const rule = repoRule(purpose);
    const body = [
      place.brief,
      ...(rule ? [rule] : []),
      ...(across.length > 1
        ? [
            `This ask touches more than one repo: ${across.join(', ')}. Do not make the changes in this thread. Work out what each repo's part is and what they must agree on (a contract, a field name, an order of work), then lay the work out with propose_plan: one step per repo, each with an ask that stands on its own and names the repo, and depends_on where one part needs another's result (for example the app's step after the contract's). Each step becomes a thread that brings in that repo and does its part; Mycroft starts each when what it depends on is done and hands it those results. You are woken when every step is finished: then check the parts fit together and report the whole with report_result.`,
          ]
        : []),
      '',
      ...background,
      ...(earlier.length === 0
        ? // After a parent's asks, given as background, the thread's own ask has
          // to be told apart from them: a session once took its whole job for
          // background and did nothing (trial of 2026-12-19).
          background.length === 0
          ? []
          : ['What is asked of this thread. This is yours to do:']
        : [
            `This continues a thread of work called "${thread.title}". Its earlier session has ended. Earlier asks in this thread, oldest first:`,
            ...earlier.map((e) => `- ${e.body}`),
            'The new ask:',
          ]),
      entry.body,
      ...news,
      ...(briefs.length > 0 ? ['', ...briefs] : []),
    ].join('\n');
    if (folder)
      await mergeRelayService
        .note(thread.id, folder.id, join(place.cwd, basename(folder.path)), place.made ?? false)
        .catch(() => undefined);
    const started = await bridgeService.start(
      {
        project_id: thread.project_id,
        title: name,
        task: thread.title.slice(0, 200),
        // A thread with no model named has one chosen for it by the router.
        model: thread.model ?? SESSION_MODEL_AUTO,
        body,
        thread_id: thread.id,
        purpose,
      },
      actor,
      place.cwd,
      entry.body,
      // Mycroft starts it: for the operator's thought, or on the ask of the
      // session that split this thread out.
      thread.origin === 'agent'
        ? { startedBy: 'session', parent_session_id: thread.origin_session_id }
        : { startedBy: 'mycroft', parent_session_id: null },
    );
    if (!started) await settle('Its project no longer exists. Say /project and a name.', false);
    else if ('error' in started)
      await settle(
        isUntrusted(started.error)
          ? trustAdvice([...(await quotaService.accountFolders()).values()])
          : `Could not start a session: ${started.error}`,
        false,
      );
    else {
      await settle(
        `I have started a session on this${folder ? ` in ${basename(folder.path)}` : ''}${started.reason ? `, on ${started.model}` : ''}.${started.reason ? ` The router chose it: ${started.reason}` : thread.model ? '' : ' The router could not choose a model, so it runs on the default.'}`,
        true,
      );
    }
  } catch (error) {
    await settle(
      `Could not hand it over: ${error instanceof Error ? error.message : String(error)}`,
      false,
    );
  } finally {
    launching.delete(entry.id);
    await touch(thread.id, actor);
  }
}

/**
 * File a new thread under the project its opening prompt named, making that
 * project when there is no record of it. Returns the project, or null when the
 * prompt named none or the operator has already filed the thread by hand.
 */
async function fileUnderNamed(
  threadId: number,
  prompt: string,
  answer: { newProject: string | null; partOf: string | null },
  projects: Awaited<ReturnType<typeof projectService.findAll>>,
  actor: Actor,
) {
  const named = namedProject(answer, prompt, projects);
  if (!named) return null;
  if ((await projectLinksService.forThread(threadId)).some((l) => l.how === 'operator'))
    return null;
  const parent = 'make' in named ? projects.find((p) => p.id === named.partOf) : undefined;
  const project =
    'existing' in named
      ? projects.find((p) => p.id === named.existing)
      : await projectService.create(
          {
            name: named.make,
            // A body of work he named, not a repo: see project.constants.
            kind: 'initiative',
            parent_id: parent?.id ?? null,
            organisation_id: parent?.organisation_id ?? null,
            description: `Named in the prompt that opened thread ${threadId}.`,
            aliases: null,
            // The rest as the table sets them for any new project.
            assemblesInstructions: false,
            requestsNeedApproval: true,
            alertsOnRequests: true,
            alertsOnChanges: false,
            keepsCheckoutCurrent: true,
          },
          actor,
        );
  if (!project) return null;
  await threadService.update(threadId, { project_id: project.id }, actor);
  await projectLinksService.add(threadId, project.id, 'prompt', actor);
  if ('make' in named)
    void noteOwn({
      kind: 'title_thread',
      thread_id: threadId,
      summary: `Made the project "${project.name}"${parent ? `, as part of ${parent.name},` : ''} because the prompt named it, and filed this thread under it. /project and a name files the thread elsewhere.`,
      detail: { project_id: project.id, parent_id: parent?.id ?? null },
    });
  return project;
}

/**
 * The lines among these that a person typed, as they typed them, oldest first:
 * what the prompt's up arrow recalls. A line Mycroft or a session put into a
 * thread (a split's ask, news of a merge) was written by the system user, and
 * a line carried over from another thread was typed somewhere else.
 */
async function typedBy(entries: ThreadEntryRow[]): Promise<string[]> {
  const system = (await authService.seedSystem()).user_id;
  return entries
    .filter((e) => e.createdBy !== system && !e.outcome?.startsWith(CARRIED))
    .map((e) => asTyped(e.kind, e.body));
}

/** A new thread's first moments: name it, file it under a project, start it. */
async function open(
  thread: ThreadRow,
  entry: ThreadEntryRow,
  actor: Actor,
  starts = true,
): Promise<void> {
  if (starts) launching.add(entry.id);
  let current = thread;
  try {
    // Records first: the repos and projects the words name. The model below
    // only files the thread when these rules settled on nothing.
    await projectLinksService.fromPrompt(thread.id, entry.body, actor).catch(() => []);
    const projects = await projectService.findAll();
    const answer = await own(
      { kind: 'title_thread', thread_id: thread.id, doing: 'Naming a new thread' },
      () =>
        titleThread({
          text: entry.body,
          projects: projects.map((p) => ({ name: p.name, description: p.description })),
        }),
      (a) =>
        a.ok
          ? {
              summary: `Named a new thread "${a.title}"${a.project ? ` and filed it under ${a.project}` : ''}${a.purpose ? `, as ${a.purpose}` : ''}`,
            }
          : { summary: `Could not name a new thread: ${a.out.slice(0, 300)}`, failed: true },
    );
    if (answer.ok) {
      // A project the prompt itself named: made if it is new, and the thread is
      // filed there, ahead of whatever the words or the model pointed to.
      const named = await fileUnderNamed(thread.id, entry.body, answer, projects, actor);
      // The operator may have renamed it or filed it while the model was thinking.
      const now = await threadService.findById(thread.id);
      const project = named ? undefined : projects.find((p) => p.name === answer.project);
      current =
        (await threadService.update(
          thread.id,
          {
            ...(now?.titledByOperator ? {} : { title: answer.title }),
            ...(now?.project_id === null && project ? { project_id: project.id } : {}),
          },
          actor,
        )) ?? thread;
      if (now?.project_id === null && project)
        await projectLinksService.add(thread.id, project.id, 'model', actor);
      // What it is for, where nobody has said: handing parts out when the work
      // spans repos, else what the titling model read in the prompt.
      if (current.purpose === null) {
        const spans =
          current.parent_id === null && (await projectLinksService.reposOf(thread.id)).length > 1;
        const purpose = spans ? 'coordinate' : answer.purpose;
        if (purpose)
          current = (await threadService.update(thread.id, { purpose }, actor)) ?? current;
      }
      await threadService.announce(thread.id);
    }
  } finally {
    // launch() takes the entry over; it is never left marked as in hand here.
    // A thread the core speaks for (`starts` false) is only named and filed.
    if (starts) await launch(current, entry, actor);
  }
}

async function addEntry(
  thread_id: number | null,
  kind: ThreadEntryRow['kind'],
  body: string,
  viaGeneral: boolean,
  actor: Actor,
) {
  const entry = await threadEntryService.create(
    { thread_id, kind, body, session_id: null, outcome: null, doneAt: null, viaGeneral },
    actor,
  );
  await touch(thread_id, actor);
  if (viaGeneral && thread_id !== null) await threadService.announce(0);
  return entry;
}

export interface SplitInput {
  relation: ThreadRelation;
  by: ThreadSplitBy;
  /** The words that caused the split. */
  why: string;
  /** Its title when one is already known; null has it named from its prompt. */
  title: string | null;
  /** Its first prompt, sent on at once; null leaves it for the operator to type. */
  prompt: string | null;
  /** Earlier prompts of the parent that belong to the new work. */
  carried: ThreadEntryRow[];
  /** The model the new thread runs on; absent or null for its parent's. */
  model?: string | null;
  /** The session that asked for the split, when one did. */
  session_id?: number | null;
  /** What the new thread's work is for, when whoever split it said. */
  purpose?: AgentPurpose | null;
  /** Whether its result wakes the waiting thread's session (thread.resultWakes). */
  resultWakes?: boolean;
}

/**
 * Split a new thread out of this one. The new thread is in the same project;
 * a session working on the parent is told when the parent waits on the new
 * thread, or when asks it was already given have moved.
 */
export async function splitOff(
  parent: ThreadRow,
  input: SplitInput,
  actor: Actor,
): Promise<ThreadRow> {
  const made = await threadService.create(
    {
      title: input.title ?? firstTitle(input.prompt ?? input.why),
      titledByOperator: false,
      pinOrder: null,
      project_id: parent.project_id,
      standing: false,
      summary: null,
      lastActivityAt: new Date(),
      closedAt: null,
      parent_id: parent.id,
      relation: input.relation,
      splitFrom: input.why,
      splitBy: input.by,
      owner: 'operator',
      // A split thread runs on the model asked for it, else its parent's.
      model: input.model ?? parent.model,
      // The operator's own split, or a suggestion they took, is still their
      // thought; a session's split is execution of a larger piece of work.
      origin: input.by === 'session' ? 'agent' : 'typed',
      origin_session_id: input.by === 'session' ? (input.session_id ?? null) : null,
      purpose: input.purpose ?? null,
      resultWakes: input.resultWakes ?? false,
      kind: 'work',
      helperKey: null,
      attention: null,
      stoppedAt: null,
      seenAt: null,
      // Only a thread the operator starts on its own is the core's.
      core: false,
    },
    actor,
  );
  // It belongs to what its parent belongs to. A part that names one repo is
  // filed under that repo, which is what brings the repo into its folder.
  await projectLinksService.inherit(made.id, parent.id, actor);
  const named = await projectLinksService
    .fromPrompt(made.id, input.prompt ?? input.why, actor)
    .catch(() => []);
  const only = named.length === 1 ? named[0] : undefined;
  const child =
    (only && only.project_id !== made.project_id
      ? await threadService.update(made.id, { project_id: only.project_id }, actor)
      : null) ?? made;
  void noteOwn({
    kind: 'split_thread',
    thread_id: child.id,
    summary: `Split "${child.title}" out of "${parent.title}" (${input.relation === 'blocking' ? 'the parent waits on it' : 'an aside'}), made by ${input.by === 'operator' ? 'the operator' : input.by === 'session' ? "a session's proposal" : 'a suggestion the operator took'}`,
    detail: { parent_id: parent.id, carried: input.carried.length },
  });
  for (const entry of input.carried) {
    await threadEntryService.create(
      {
        thread_id: child.id,
        kind: 'note',
        body: entry.body,
        session_id: null,
        outcome: `${CARRIED} "${parent.title}".`,
        doneAt: new Date(),
        viaGeneral: false,
      },
      actor,
    );
    await threadEntryService.update(
      entry.id,
      { outcome: `${entry.outcome ?? ''} Later moved to the thread "${child.title}".`.trim() },
      actor,
    );
  }
  // A session that proposed the split was told, in answer to its proposal,
  // that the work is not its to do and that the result will come back to it.
  // Telling it again woke it only to say it had nothing to do, re-reading its
  // whole conversation each time (thread 168, 2026-12-20: ten such notices, at
  // up to 300,000 tokens a call). It is told only of a split someone else made.
  if (input.by !== 'session' && (input.relation === 'blocking' || input.carried.length > 0)) {
    const moved =
      input.carried.length === 0
        ? []
        : [
            'These earlier asks moved with it. Stop work on them here:',
            ...input.carried.map((e) => `- ${e.body}`),
          ];
    void tellThread(
      parent.id,
      [
        // A thread still to be named is not called by its opening words.
        // That it is not this session's work is said before what the work is,
        // and only the gist of it is given (see `brief`).
        `Mycroft: a line of work has been split out of this thread into a thread of its own${input.title === null ? '' : `, "${child.title}"`}. Another session is doing it. Do NOT do that work here; this is only to let you know.`,
        `What it is, in brief: ${brief(input.why)}`,
        ...moved,
        input.relation === 'blocking'
          ? 'This thread waits on it. Carry on with whatever does not depend on it; its result will be sent to you when it is finished.'
          : 'This thread does not wait on it.',
      ].join('\n'),
      actor,
      { kind: 'notice', topic: 'split' },
    ).catch(() => undefined);
  }
  if (input.prompt !== null) {
    const entry = await addEntry(child.id, 'prompt', input.prompt, false, actor);
    if (input.title === null) void open(child, entry, actor);
    else void launch(child, entry, actor);
  }
  await touch(child.id, actor);
  await touch(parent.id, actor);
  return child;
}

/**
 * What a thread last reported, for the thread that waits on it: its standing
 * result packet, with how its work was delivered when it went through the
 * gate; else, for sessions that never used a packet, their last report or
 * message.
 */
async function resultOf(threadId: number): Promise<string | null> {
  const packets = await resultPacketService.findForThreads([threadId]);
  const own = standingResult(packets.filter((p) => p.source === 'agent'));
  const delivered = (await deliveryService.findForThread(threadId))
    .filter((d) => d.stage === 'delivered')
    // Where each repo stands, exactly: not every one that is over was merged or even pushed.
    .map((d) => `Where its work in ${d.repo} stands: ${deliveredLine(d as Delivery)}`);
  if (own)
    return [
      packetText({ ...own, details: own.details as PacketDetails | null }),
      ...delivered,
    ].join('\n');
  const sessions = await agentSessionService.findForThreads([threadId]);
  for (const session of [...sessions].reverse()) {
    const timeline = await bridgeService.timeline(session.id, RECENT);
    const report = [...(timeline?.items ?? [])].reverse().find((i) => i.kind === 'report');
    if (report) return report.text;
    if (session.lastMessage) return session.lastMessage;
  }
  return null;
}

// Told whenever a thread closes, with what it last reported, after the
// waiting thread has been sent that report. A thread that one of
// `resultClaims` claims has its waiting thread's session dealt with by that
// claimant, so the report alone never wakes it (a plan step:
// threads/plans.service.ts).
/**
 * Something that may take the first line of an operator's thread before a
 * session starts for it (threads/intake.service.ts): it returns what the
 * operator is told when it did, null when the thread should start as usual.
 */
type FirstLineHandler = (thread: ThreadRow, text: string, actor: Actor) => Promise<string | null>;

/**
 * Something a new session of a thread is told about it when it starts: the
 * plan Mycroft is running for it (plans.service; thread 233, 2026-12-28: the
 * thread's session said no plan had been proposed while nine steps of one ran).
 */
type BriefHandler = (thread: ThreadRow) => Promise<string | null>;
const briefHandlers: BriefHandler[] = [];
export function onBrief(handler: BriefHandler): void {
  briefHandlers.push(handler);
}

/** Puts "delete this thread?" to the operator in the yellow box (questions.service). */
let deleteAsker: ((thread: ThreadRow, actor: Actor) => Promise<void>) | null = null;
export function onDeleteAsked(ask: (thread: ThreadRow, actor: Actor) => Promise<void>): void {
  deleteAsker = ask;
}
/**
 * Mycroft's core (core/core.service.ts), which reads every line typed in a
 * thread it speaks for (`thread.core`) in place of a session. It registers
 * itself here, so this file never imports the core. It settles when the line
 * has been answered.
 */
type CoreLine = (thread: ThreadRow, entry: ThreadEntryRow, actor: Actor) => Promise<void>;
let coreLine: CoreLine | null = null;
export function onCoreLine(handler: CoreLine): void {
  coreLine = handler;
}
/** Hand a line to the core; it counts as being read until the core has answered it. */
function heardByCore(thread: ThreadRow, entry: ThreadEntryRow, actor: Actor): void {
  if (!coreLine) return;
  handling.add(entry.id);
  void coreLine(thread, entry, actor)
    .catch((error) => console.error('core turn failed', thread.id, error))
    .finally(() => handling.delete(entry.id));
}
/**
 * Work Mycroft's core runs for a thread that a limit is holding (core/
 * work.service.ts): on /go it is started anyway. Gives the titles of what it
 * started. Registered from the core, so this file never imports it.
 */
type GoHandler = (thread: ThreadRow) => Promise<string[]>;
let heldWork: GoHandler | null = null;
export function onGo(handler: GoHandler): void {
  heldWork = handler;
}
const firstLineHandlers: FirstLineHandler[] = [];
export function onFirstLine(handler: FirstLineHandler): void {
  firstLineHandlers.push(handler);
}

/**
 * Something that may keep a session's finished split open (the done gate,
 * threads/delivery.service.ts): true when it holds the thread, which it then
 * closes itself when it is ready.
 */
type CloseHold = (thread: ThreadRow) => Promise<boolean>;
const closeHolds: CloseHold[] = [];
type TypedAnswer = (
  questionId: number,
  option: number | undefined,
  text: string | undefined,
  actor: Actor,
) => Promise<string>;

// PLACEHOLDER, not measured: how many levels under a thread its questions are
// gathered from. A list's step under a thread, and a thread split from that
// step, are the deepest seen so far.
const QUESTION_DEPTH = 3;

/**
 * The questions waiting on the operator in a thread and the threads under it,
 * oldest first, as the line typed there is routed to them (typedAnswer.ts).
 */
async function openQuestionsAround(thread: ThreadRow): Promise<OpenQuestion[]> {
  const out: (OpenQuestion & { at: number })[] = [];
  let level: ThreadRow[] = [thread];
  for (let depth = 0; depth <= QUESTION_DEPTH && level.length > 0; depth++) {
    const next: ThreadRow[] = [];
    for (const t of level) {
      for (const q of await operatorQuestionService.findOpenForThread(t.id)) {
        const options = (q.options ?? []) as { label: string; action?: { do?: string } }[];
        out.push({
          id: q.id,
          where: t.id === thread.id ? null : t.title,
          question: q.question,
          options,
          settle: options.some((o) => o.action?.do === 'settle_delivery'),
          fromReply: fromReply(q),
          at: q.createdAt.getTime(),
        });
      }
      if (depth < QUESTION_DEPTH) next.push(...(await threadService.findChildren(t.id)));
    }
    level = next;
  }
  return out.sort((a, b) => a.at - b.at).map(({ at: _at, ...q }) => q);
}

// PLACEHOLDER, not measured: how far back answered questions count as the ones
// a line of numbers was typed for, long enough to cover an old list on screen.
const ANSWERED_LOOKBACK_MS = 2 * 60 * 60_000;

/** The questions answered lately in a thread and the threads under it, oldest first. */
async function answeredAround(thread: ThreadRow): Promise<AnsweredQuestion[]> {
  const since = Date.now() - ANSWERED_LOOKBACK_MS;
  const titles = new Map<number, string>();
  let level: ThreadRow[] = [thread];
  for (let depth = 0; depth <= QUESTION_DEPTH && level.length > 0; depth++) {
    const next: ThreadRow[] = [];
    for (const t of level) {
      titles.set(t.id, t.title);
      if (depth < QUESTION_DEPTH) next.push(...(await threadService.findChildren(t.id)));
    }
    level = next;
  }
  const rows = await operatorQuestionService.findForThreads([...titles.keys()]);
  return rows
    .filter((q) => q.status === 'answered' && q.answeredAt && q.answeredAt.getTime() >= since)
    .sort((a, b) => (a.answeredAt?.getTime() ?? 0) - (b.answeredAt?.getTime() ?? 0))
    .map((q) => ({
      where: q.thread_id === thread.id ? null : (titles.get(q.thread_id ?? 0) ?? null),
      question: q.question,
      answer: String(q.answer ?? ''),
      at: clock(q.answeredAt as Date),
    }));
}

// PLACEHOLDER, not measured: how long a finished operation stays in the strip,
// long enough to be seen on coming back to the console.
const OPERATIONS_SHOWN_MS = 30 * 60_000;

const clock = (at: Date) => at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** The facts for "where are we", from Mycroft's own records only (standing.ts). */
async function standingOf(thread: ThreadRow, open: OpenQuestion[], actor: Actor): Promise<string> {
  const [card] = await cards([thread], actor);
  const worker = card?.workers.find((w) => w.state === 'working');
  const now =
    card?.state === 'running'
      ? `its session is working${worker?.line || worker?.command ? `: ${worker.line ?? worker.command}` : ''}.`
      : card?.state === 'needs_you'
        ? 'it is waiting on you.'
        : card?.state === 'waiting'
          ? `waiting to start: ${card.blocked ?? 'for room'}.`
          : card?.state === 'done'
            ? 'it is closed.'
            : card?.deploying
              ? `${card.deploying.project} is ${card.deploying.state === 'running' ? 'deploying' : card.deploying.state === 'held' ? 'waiting for your yes to deploy' : 'queued to deploy'} to ${card.deploying.environment}${card.deploying.url ? ` (${card.deploying.url})` : ''}. I will tell you when it is done.`
              : card?.waitingOn
                ? `waiting on a job its session started (\`${card.waitingOn.job}\`)${card.waitingOn.said ? `. It said: ${card.waitingOn.said}` : '.'} It picks up by itself when the job ends.`
                : 'nothing is running in it right now.';
  const standingResult = async (threadId: number | null) => {
    if (threadId === null) return null;
    const packets = (await resultPacketService.findForThreads([threadId])).filter(
      (p) => p.source === 'agent' && p.kind !== 'progress',
    );
    return packets.at(-1)?.summary ?? null;
  };
  const pieces: StandingPiece[] = [];
  const [plan] = await planService.findLatestForThreads([thread.id]);
  const inPlan = new Set<number>();
  if (plan)
    for (const step of await planStepService.findForPlan(plan.id)) {
      if (step.thread_id !== null) inPlan.add(step.thread_id);
      const child = step.thread_id === null ? null : await threadService.findById(step.thread_id);
      pieces.push({
        title: step.title,
        state: step.state,
        result:
          step.state === 'done' ? ((await standingResult(step.thread_id)) ?? step.result) : null,
        reason: step.state === 'set_aside' || step.state === 'held' ? step.result : null,
      });
      if (child && step.state === 'started' && child.closedAt) inPlan.add(child.id);
    }
  const children = (await threadService.findChildren(thread.id)).filter(
    (c) => c.kind === 'work' && !inPlan.has(c.id),
  );
  for (const c of await cards(children, actor))
    pieces.push({
      title: c.title,
      state: c.state,
      result: c.state === 'done' ? await standingResult(c.id) : null,
      reason: c.state === 'needs_you' ? c.blocked : null,
    });
  const delivered: string[] = [];
  for (const t of [thread, ...children])
    for (const d of (await deliveryService.findForThread(t.id)) as Delivery[])
      if (d.prUrl)
        delivered.push(`${t.title}: #${d.prNumber} ${d.prUrl} (${d.stage.replace('_', ' ')})`);
  const sessions = await agentSessionService.findForThreads([thread.id]);
  const progress = (
    await busMessageService.findOfKindFrom(
      sessions.map((s) => s.id),
      'progress',
    )
  ).at(-1);
  const last = sessions.at(-1);
  const latest = progress
    ? { text: progress.body, at: clock(progress.createdAt) }
    : last?.lastMessage
      ? { text: last.lastMessage, at: clock(last.stateSince ?? last.updatedAt) }
      : null;
  return standingText({
    title: thread.title,
    now,
    pieces,
    questions: open.map((q) => ({ where: q.where, question: q.question })),
    delivered,
    latest,
  });
}
let typedAnswer: TypedAnswer | null = null;
/** How a line typed in a thread answers a question that carries out an action (questions.service). */
export function onTypedAnswer(handler: TypedAnswer): void {
  typedAnswer = handler;
}

export function holdCloseWhile(hold: CloseHold): void {
  closeHolds.push(hold);
}

type ClosedHandler = (closed: ThreadRow, result: string | null, actor: Actor) => Promise<void>;
const closedHandlers: ClosedHandler[] = [];
const resultClaims: ((closed: ThreadRow) => Promise<boolean>)[] = [];
export function onThreadClosed(
  handler: ClosedHandler,
  claimsResult?: (closed: ThreadRow) => Promise<boolean>,
): void {
  closedHandlers.push(handler);
  if (claimsResult) resultClaims.push(claimsResult);
}

/** Close a thread for a reason given in `by` (a plan cancelling a step), as closing it any other way does. */
export async function closeThreadBy(target: ThreadRow, actor: Actor, by: string): Promise<void> {
  if (target.closedAt === null) await closeThread(target, actor, by);
}

/**
 * Close a thread, and send the thread that waits on it how it ended.
 * `tellWaiting` false leaves that out: the waiting thread is being closed too.
 */
async function closeThread(
  target: ThreadRow,
  actor: Actor,
  by: string,
  tellWaiting = true,
): Promise<void> {
  await threadService.update(target.id, { closedAt: new Date() }, actor);
  await touch(target.id, actor);
  // Nothing more will be asked of its sessions; a later /reopen wakes them.
  void bridgeService.restThread(target.id).catch(() => undefined);
  const result = await resultOf(target.id);
  let handled = false;
  for (const claims of resultClaims) if (await claims(target).catch(() => false)) handled = true;
  if (tellWaiting && target.parent_id !== null && target.relation === 'blocking') {
    // The result is shown to the operator in the waiting thread whether or not
    // its session is woken (the history draws it as a report). The session is
    // woken for it only when it said, splitting the work out, that it would
    // carry on with the result, or when the waiting thread is itself a
    // session's split: nobody talks in that one, and it has to carry on to
    // report in turn. Otherwise it gets it with its next turn: waking it
    // re-read its whole conversation only for it to pass the report on
    // (thread 168, 2026-12-20: nine reports, about 4.5 million tokens).
    const waiting = await threadService.findById(target.parent_id);
    const wake = !handled && (target.resultWakes || waiting?.splitBy === 'session');
    await tellThread(
      target.parent_id,
      [
        `Mycroft: the thread "${target.title}", which split out of this one and which this one waited on, has been closed by ${by}.`,
        result ? `Its last report:\n${result}` : 'It left no report.',
      ].join('\n'),
      actor,
      { kind: 'result', asked: wake },
    ).catch(() => undefined);
    await touch(target.parent_id, actor);
  }
  for (const told of closedHandlers) await told(target, result, actor).catch(() => undefined);
}

// A thread that a session proposed is finished when its session has reported
// its result, or at least finished a turn, and been put to sleep with nothing
// waiting on it: Mycroft closes
// it, which also sends that result to a thread that waited on it. A thread the
// operator started, split or took from a suggestion is theirs to close, and is
// never closed here.
// A session that finished a turn may have committed, merged or pushed: look
// at where every thread's branch now stands.
// A session has stopped working: hand on the prompts that waited for room.
// Fairly, not by size: the one whose piece of work has the fewest sessions at
// work goes first, then the oldest, so one large list cannot take every place
// while other work waits (the operator, 2026-12-26, replacing a fixed number
// of sessions per thread). Each is checked against the limits again as it starts.
let handingOn = false;
const handOnWaiting = () => {
  if (handingOn) return;
  handingOn = true;
  void (async () => {
    try {
      const actor = await systemActorOf();
      const queue: { entry: ThreadEntryRow; thread: ThreadRow; live: number; order: number }[] = [];
      for (const [order, entry] of (
        await threadEntryService.findWaitingForRoom(WAITING_FOR_ROOM)
      ).entries()) {
        if (entry.thread_id === null || launching.has(entry.id)) continue;
        const thread = await threadService.findById(entry.thread_id);
        if (!thread || thread.closedAt) continue;
        queue.push({ entry, thread, live: await limitsService.liveIn(thread), order });
      }
      queue.sort((a, b) => a.live - b.live || a.order - b.order);
      for (const { entry, thread } of queue) {
        await launch(thread, entry, actor);
        const now = await threadEntryService.findById(entry.id);
        // Still no room: the ones behind it wait too.
        if (now && now.doneAt === null && isWaitingForRoom(now.outcome)) break;
      }
    } finally {
      handingOn = false;
    }
  })().catch(() => undefined);
};
agentSessionService.onStoppedWorking(handOnWaiting);
// The thread a session was working for has stopped: say when, so the list can
// mark it until the operator has looked (finishedUnseen).
agentSessionService.onStoppedWorking((threadId) => {
  if (threadId === null) return;
  void (async () => {
    await threadService.update(threadId, { stoppedAt: new Date() }, await systemActorOf());
    await threadService.announce(threadId);
  })().catch(() => undefined);
});
// A limit that was raised or taken away makes room as well.
workLimitService.onChanged(handOnWaiting);
// So does a node that has quietened: each reading of its load is a chance.
loadService.onRead(handOnWaiting);
// And a chance to say that there is room for more (roomNotice.ts).
loadService.onRead(() => void roomNoticeService.check().catch(() => undefined));

// A session grown too long is replaced by a fresh one with a handover.
bridgeService.onReplace((session, actor) => replaceService.replaceIfLong(session, actor));

bridgeService.onSleep(async () => {
  void mergeRelayService.check().catch(() => undefined);
});

bridgeService.onSleep(async (session) => {
  if (session.thread_id === null) return;
  const thread = await threadService.findById(session.thread_id);
  if (!thread || thread.closedAt || thread.owner !== 'operator' || thread.splitBy !== 'session')
    return;
  const reported = await sessionEventService.findOfTypeForSession(session.id, 'bus.result');
  // A session that finished its turn without calling report_result (small
  // models sometimes do) still finished: its last message stands as its result.
  // One that never said anything has not done the work, and is left open.
  if (reported.length === 0 && !session.lastMessage) return;
  const how =
    reported.length > 0
      ? 'its session reported its result and finished'
      : 'its session finished without reporting, so its last message was taken as the result';
  for (const hold of closeHolds) if (await hold(thread).catch(() => false)) return;
  const actor = await systemActorOf();
  await closeThread(thread, actor, `Mycroft, because ${how}`);
  void noteOwn({
    kind: 'close_thread',
    thread_id: thread.id,
    session_id: session.id,
    summary: `Closed "${thread.title}": a session proposed it, and ${how}`,
  });
});

/**
 * Start a thread from a prompt. `typed` is the line as it already stands on
 * the general line, when Mycroft read it there first: it is moved into the new
 * thread, so it is not listed twice.
 */
async function startThread(
  text: string,
  actor: Actor,
  model?: string | null,
  typed?: ThreadEntryRow,
): Promise<ThreadSaid> {
  const thread = await threadService.create(
    {
      title: firstTitle(text),
      titledByOperator: false,
      pinOrder: null,
      project_id: null,
      standing: false,
      summary: null,
      lastActivityAt: new Date(),
      closedAt: null,
      parent_id: null,
      relation: null,
      splitFrom: null,
      splitBy: null,
      owner: 'operator',
      model: model ?? null,
      origin: 'typed',
      origin_session_id: null,
      purpose: null,
      kind: 'work',
      helperKey: null,
      attention: null,
      stoppedAt: null,
      seenAt: null,
      resultWakes: false,
      // Mycroft's core speaks for a thread started while it is switched on
      // (MYCROFT_CORE=1; core/core.service.ts). Never set otherwise.
      core: process.env['MYCROFT_CORE'] === '1',
    },
    actor,
  );
  const moved = typed
    ? await threadEntryService.update(typed.id, { thread_id: thread.id }, actor)
    : undefined;
  if (moved) await threadService.announce(0);
  const entry = moved ?? (await addEntry(thread.id, 'prompt', text, true, actor));
  if (thread.core && coreLine) {
    // The core reads the line; the thread is still named and filed, and no
    // session is started for it.
    heardByCore(thread, entry, actor);
    void open(thread, entry, actor, false);
  } else void open(thread, entry, actor);
  return said(
    'started',
    thread.id,
    `New thread: "${thread.title}". Naming it and finding its project.`,
  );
}

async function finish(entry: ThreadEntryRow, outcome: string, actor: Actor): Promise<void> {
  await threadEntryService.update(entry.id, { doneAt: new Date(), outcome }, actor);
  await threadService.announce(0);
}

/**
 * A line typed with no thread in focus is said to Mycroft. It is kept at once
 * and read in the background, so the prompt is free for the next line; what
 * came of it appears under it on the general line.
 */
async function hearGeneral(text: string, actor: Actor, model?: string | null): Promise<ThreadSaid> {
  const waiting = held.get(actor.id);
  held.delete(actor.id);
  const entry = await addEntry(null, 'prompt', text, true, actor);
  if (waiting && isYes(text)) {
    const told: string[] = [];
    for (const line of waiting)
      told.push((await threadsService.say({ text: line, thread_id: null }, actor)).message);
    await finish(entry, told.join(' '), actor);
    return said('changed', null, told.join(' '));
  }
  if (waiting && isNo(text)) {
    await finish(entry, 'Left open.', actor);
    return said('changed', null, 'Left open.');
  }
  void answerGeneral(entry, text, actor, model);
  // The line's id goes back with the answer: if it becomes a thread, the
  // console takes the operator to it.
  return { ...said('heard', null, 'Mycroft is reading it.'), entry_id: entry.id };
}

async function answerGeneral(
  entry: ThreadEntryRow,
  text: string,
  actor: Actor,
  model?: string | null,
): Promise<void> {
  let answer: GeneralAnswer = { kind: 'work' };
  try {
    // Mycroft's own agent is told of the operator's lines of work, not of helpers inside them.
    const listed = (await threadsService.overview(actor)).threads.filter(
      (t) => t.owner !== 'mycroft' && t.kind === 'work',
    );
    const earlier = (await threadEntryService.findGeneral(RECENT))
      .filter((e) => e.id !== entry.id)
      .slice(-GENERAL_EARLIER)
      .map((e) => ({
        said: e.body,
        came: e.outcome ?? (e.thread_id === null ? null : `It went to thread ${e.thread_id}.`),
      }));
    const capacity = capacityLines(
      {
        ...(await limitsService.capacity()),
        backlog: await threadEntryService.countOpen(),
        quotas: await quotaService.standing(),
        nodes: await loadService.standing(),
      },
      new Date(),
    );
    const read = await own(
      {
        kind: 'answer_line',
        doing: 'Reading a line typed to Mycroft',
        detail: { line: text.slice(0, 300) },
      },
      () =>
        readGeneralLine({
          text,
          earlier,
          capacity,
          threads: listed.map((t) => ({
            id: t.id,
            title: t.title,
            state: t.state,
            pinned: t.pinOrder != null,
            parent: t.parent_id,
            project: t.project,
            now: t.needs[0]?.reason ?? t.workers.find((w) => w.state === 'working')?.line ?? null,
          })),
        }),
      (r) =>
        r.ok
          ? {
              summary: `Read "${firstTitle(text)}" as ${r.answer.kind === 'work' ? 'new work' : r.answer.kind === 'console' ? 'an instruction about threads' : `a ${r.answer.kind}`}`,
              detail: { answer: r.answer },
            }
          : {
              summary: `Could not read a line typed to it, so started a thread: ${r.out}`,
              failed: true,
            },
    );
    if (read.ok) answer = read.answer;
  } catch {
    // Not being able to read it must not lose it: it becomes a thread.
  }
  try {
    if (answer.kind === 'work') {
      await startThread(text, actor, model, entry);
      return;
    }
    if (answer.kind === 'note') {
      await threadEntryService.update(
        entry.id,
        { kind: 'note', outcome: 'Kept as a note. Nothing was started.' },
        actor,
      );
      await threadService.announce(0);
      return;
    }
    if (answer.kind === 'question') return await finish(entry, answer.reply, actor);
    const told: string[] = [];
    for (const line of answer.lines.filter((l) => !closes(l)))
      told.push((await threadsService.say({ text: line, thread_id: null }, actor)).message);
    const closing = answer.lines.filter(closes);
    if (closing.length > 0) {
      held.set(actor.id, closing);
      const ids = closing.map((l) => Number(/^@(\d+)/.exec(l)?.[1]));
      const titles = (await Promise.all(ids.map((id) => threadService.findById(id))))
        .map((t) => (t ? `"${t.title}"` : null))
        .filter(Boolean);
      told.push(
        `Say yes to close ${titles.join(', ')}; anything else leaves ${titles.length === 1 ? 'it' : 'them'} open.`,
      );
    }
    // When all it worked out was a close, its own "closing it" would be untrue: nothing is closed yet.
    const reply = closing.length === answer.lines.length ? '' : answer.reply;
    await finish(entry, [reply, ...told].filter(Boolean).join(' '), actor);
  } catch (error) {
    await finish(
      entry,
      `Mycroft could not act on this: ${error instanceof Error ? error.message : String(error)}`,
      actor,
    );
  }
}

export const threadsService = {
  /** Every recent thread as the console lists it. */
  async overview(actor: Actor): Promise<ThreadsOverview> {
    const recent = await threadService.findRecent(RECENT);
    // A pinned thread is always listed, however old it is.
    const older = (await threadService.findPinned()).filter(
      (p) => !recent.some((t) => t.id === p.id),
    );
    // What the listed threads set off inside their sessions, each a thread of its own.
    const helpers = await threadService.findHelpersUnder([...recent, ...older].map((t) => t.id));
    const general = await threadEntryService.findGeneral(RECENT);
    const threads = await cards([...recent, ...older, ...helpers], actor);
    return {
      threads,
      needsYou: needsList(
        threads,
        (await operatorQuestionService.findOpen()).map((q) => ({
          thread_id: q.thread_id,
          createdAt: q.createdAt,
          view: questionView(q),
        })),
        await noticeService.findOpen(),
      ),
      opened: general.flatMap((e) =>
        e.thread_id === null ? [] : [{ entry_id: e.id, thread_id: e.thread_id }],
      ),
      answered: general.flatMap((e) =>
        e.doneAt !== null && e.outcome ? [{ entry_id: e.id, outcome: e.outcome }] : [],
      ),
      capacity: await limitsService.capacity(),
      backlog: await threadEntryService.countOpen(),
      quotas: await quotaService.standing(),
      nodes: await loadService.standing(),
      operations: await deploymentsService.operations(new Date(Date.now() - OPERATIONS_SHOWN_MS)),
    };
  },

  /**
   * What was said in a thread, or on the general line when no thread is named.
   * Null for a thread that does not exist.
   */
  async transcript(threadId: number | undefined, actor: Actor): Promise<ThreadTranscript | null> {
    const items: TranscriptItem[] = [];
    const add = (entry: ThreadEntryRow, who: string | null) => {
      items.push({
        key: `t${entry.id}`,
        at: entry.createdAt,
        kind: entry.kind,
        voice: voiceOf(entry.kind),
        text: entry.body,
        who,
      });
      if (entry.outcome)
        items.push({
          key: `o${entry.id}`,
          at: entry.doneAt ?? entry.updatedAt ?? entry.createdAt,
          kind: 'mycroft',
          // What became of a line the operator typed is Mycroft's answer to
          // it, said to them, not background: it is how they know it was heard.
          voice:
            entry.kind === 'prompt'
              ? 'speaks'
              : voiceOf('mycroft', { general: threadId === undefined }),
          text: entry.outcome,
          who: null,
        });
    };

    if (threadId === undefined) {
      const entries = await threadEntryService.findGeneral(RECENT);
      const titles = new Map((await threadService.findRecent(RECENT)).map((t) => [t.id, t.title]));
      for (const entry of entries)
        add(entry, entry.thread_id === null ? null : (titles.get(entry.thread_id) ?? null));
      return { thread: null, items, history: await typedBy(entries) };
    }

    const row = await threadService.findById(threadId);
    if (!row) return null;
    const [card] = await cards([row], actor);
    if (!card) return null;
    if (row.owner === 'mycroft') {
      // One of Mycroft's own threads: what it did, oldest first.
      const actions = await orchestratorActionService.findLatestForOwnThread(threadId, RECENT);
      const titles = new Map((await threadService.findRecent(RECENT)).map((t) => [t.id, t.title]));
      for (const action of actions.reverse())
        items.push({
          key: `a${action.id}`,
          at: action.createdAt,
          kind: 'mycroft',
          voice: 'background',
          text: `${action.failed ? 'FAILED: ' : ''}${action.summary}${action.thread_id !== null && titles.has(action.thread_id) ? ` (for "${titles.get(action.thread_id)}")` : ''}${action.durationMs !== null && action.durationMs >= 1000 ? ` · ${(action.durationMs / 1000).toFixed(1)}s` : ''}`,
          who: null,
        });
      return { thread: card, items, history: [] };
    }
    if (row.kind === 'helper') {
      // A helper's log is what it did: who started it, each tool call, and its end.
      const session =
        row.origin_session_id === null
          ? undefined
          : await agentSessionService.findById(row.origin_session_id);
      items.push({
        key: 'helper-start',
        at: row.createdAt,
        kind: 'lifecycle',
        voice: 'speaks',
        text: `Started by ${session?.title ?? 'a session'} as a helper${row.summary ? ` (${row.summary})` : ''}, to do: ${row.title}`,
        who: session?.title ?? null,
      });
      const calls =
        row.origin_session_id === null || row.helperKey === null
          ? []
          : await sessionEventService.findCommands(row.origin_session_id, row.helperKey, RECENT);
      for (const call of calls.reverse()) {
        const command = readCommand(call);
        items.push({
          key: command.key,
          at: command.at,
          kind: 'lifecycle',
          voice: 'background',
          text: `${command.name} ${command.summary}`.trim(),
          who: null,
        });
      }
      // What it said itself, between its tool calls, in the order it happened.
      const words =
        row.origin_session_id === null || row.helperKey === null
          ? []
          : await helpersService.wordsOf(row.origin_session_id, row.helperKey);
      for (const word of words)
        items.push({
          key: word.key,
          at: word.at,
          kind: 'reply',
          voice: 'speaks',
          text: word.text,
          who: row.summary ? `${row.summary} helper` : 'helper',
        });
      const started = items.shift();
      items.sort((a, b) => a.at.getTime() - b.at.getTime());
      if (started) items.unshift(started);
      if (row.closedAt)
        items.push({
          key: 'helper-end',
          at: row.closedAt,
          kind: 'lifecycle',
          voice: 'record',
          text: `Finished after ${calls.length} tool ${calls.length === 1 ? 'call' : 'calls'}. What it found went back to ${session?.title ?? 'its session'}.`,
          who: null,
        });
      return { thread: card, items, history: [] };
    }
    const entries = await threadEntryService.findForThreads([threadId]);
    for (const entry of entries) add(entry, null);
    // What Mycroft wants looked at here, in its own words.
    if (row.attention)
      items.push({
        key: `attention-${row.updatedAt.getTime()}`,
        at: row.lastActivityAt,
        kind: 'mycroft',
        // Said to the operator, so it is drawn as speech and not as background.
        voice: 'speaks',
        text: row.attention,
        who: null,
      });
    // What Mycroft's core said in the thread with nothing typed: a result
    // that came back, a problem, a stall. A turn a line set off is already
    // here as what became of that line.
    if (row.core)
      for (const turn of await coreTurnService.unpromptedForThread(threadId, RECENT))
        items.push({
          key: `c${turn.id}`,
          at: turn.createdAt,
          kind: 'mycroft',
          voice: 'speaks',
          text: turn.reply,
          who: null,
        });
    if (row.core) {
      // The conversation of a thread the core speaks for is the operator's
      // lines and what Mycroft said back, and nothing else: what its pieces of
      // work did, said and recorded is the core's to read and to tell, and is
      // seen in the Work list and Output tabs. The questions here are the ones
      // Mycroft itself put to the operator in this thread.
      for (const q of await operatorQuestionService.findForThreads([threadId]))
        if (q.session_id === null)
          items.push({
            key: `q${q.id}`,
            at: q.createdAt,
            kind: 'question',
            voice: 'speaks',
            text: q.question,
            who: null,
            question: questionView(q),
          });
      items.sort((a, b) => a.at.getTime() - b.at.getTime() || a.key.localeCompare(b.key));
      return { thread: card, items, history: await typedBy(entries) };
    }
    // Where it came from, and what split out of it.
    const lifecycle = (key: string, at: Date, text: string) =>
      items.push({ key, at, kind: 'lifecycle', voice: 'background', text, who: null });
    if (row.parent_id !== null) {
      const parent = await threadService.findById(row.parent_id);
      lifecycle(
        'split-from',
        row.createdAt,
        `Split out of "${parent?.title ?? `thread ${row.parent_id}`}" (${row.relation === 'blocking' ? 'it waits on this' : 'an aside'})${row.splitFrom ? `: ${firstTitle(row.splitFrom)}` : ''}`,
      );
      // Closed: said plainly, with where its work went, so it does not look
      // as if it is still listening (the operator, 2026-12-27).
      if (row.closedAt)
        items.push({
          key: 'reported-to',
          at: row.closedAt,
          kind: 'mycroft',
          voice: 'speaks',
          text: `This thread is closed. Its last report went back to "${parent?.title ?? `thread ${row.parent_id}`}", and anything typed here goes there too.`,
          who: null,
        });
    }
    for (const child of await threadService.findChildren(threadId)) {
      // The thread a piece of the core's work is done in is not something the
      // operator deals with: the core speaks of the work itself.
      if (child.kind === 'item') continue;
      lifecycle(
        `split-${child.id}`,
        child.createdAt,
        `Split off "${child.title}" (${child.relation === 'blocking' ? 'this waits on it' : 'an aside'})`,
      );
      if (child.closedAt)
        lifecycle(`split-done-${child.id}`, child.closedAt, `"${child.title}" was closed`);
    }
    // News of merges Mycroft carried to this thread, and what it did to the
    // operator's checkout because of it.
    for (const action of await orchestratorActionService.findOfKindsForThread(threadId, [
      'relay_merge',
      'update_checkout',
      'conflict',
      'risk_check',
      'hold_work',
      'settled_question',
    ]))
      items.push({
        key: `a${action.id}`,
        at: action.createdAt,
        kind: 'mycroft',
        voice: voiceOf('mycroft', { action: action.kind, routine: routineCheck(action) }),
        text: `${action.failed ? 'FAILED: ' : ''}${action.summary}`,
        who: null,
      });
    // Deployments for this thread: when each started and how it ended.
    for (const d of await deploymentService.findForThread(threadId)) {
      const [op] = (await deploymentsService.operations(new Date(0))).filter((o) => o.id === d.id);
      const where = op ? `${op.project} to ${op.environment}` : `deployment #${d.id}`;
      items.push({
        key: `dep${d.id}`,
        at: d.startedAt ?? d.createdAt,
        kind: 'mycroft',
        voice: 'speaks',
        text: `${d.state === 'held' ? 'Waiting for your yes to deploy' : 'Deploying'} ${d.ref} of ${where} (deployment #${d.id})${d.url ? `: ${d.url}` : ''}.`,
        who: null,
      });
      if (d.finishedAt)
        items.push({
          key: `dep${d.id}-end`,
          at: d.finishedAt,
          kind: 'mycroft',
          voice: 'speaks',
          text:
            d.state === 'done'
              ? `Deployed ${d.ref} of ${where} (deployment #${d.id}).`
              : `Deploying ${d.ref} of ${where} ${d.state === 'declined' ? 'was declined' : 'failed'} (deployment #${d.id}). ${(d.log ?? '').split('\n').slice(-3).join(' ')}`,
          who: null,
        });
    }
    // What its sessions have committed, read from git now: said to the
    // operator, at the time of the latest commit.
    for (const worktree of await threadWorktreeRepository.findForThread(threadId)) {
      const work = await readBranchWork(worktree).catch(() => null);
      if (work)
        items.push({
          key: `w${worktree.id}`,
          at: work.latestAt,
          kind: 'mycroft',
          voice: 'speaks',
          text: branchLine(work),
          who: null,
        });
    }
    // Decisions its sessions put in the log, where they were made. A conflict's
    // resolution is already here as the conflict's own line.
    const mine = new Set((await agentSessionService.findForThreads([threadId])).map((s) => s.id));
    for (const decision of await decisionService.findAll())
      if (
        decision.kind !== 'conflict' &&
        (decision.thread_id === threadId ||
          (decision.fromSession_id !== null && mine.has(decision.fromSession_id)))
      )
        items.push({
          key: `d${decision.id}`,
          at: decision.createdAt,
          kind: 'decision',
          voice: 'record',
          text: `${decision.kind} #${decision.id}: ${decision.title}\n${decision.decision.trim()}`,
          who: null,
          decision: {
            id: decision.id,
            scope: decision.scope,
            scopeAsked: decision.scopeAsked,
            review: decision.review,
          },
        });
    // A session writing into a notes or rules file is setting something down
    // for later sessions, whether or not it recorded a decision: say so here.
    for (const event of await sessionEventService.findNoteWrites([...mine])) {
      const file = (
        (event.payload as Record<string, unknown> | null)?.['tool_input'] as
          | Record<string, unknown>
          | undefined
      )?.['file_path'];
      items.push({
        key: `n${event.id}`,
        at: event.createdAt,
        kind: 'mycroft',
        voice: 'record',
        text: `A session wrote to a notes or rules file: ${typeof file === 'string' ? file : 'unknown file'}. What is written there is read by later sessions.`,
        who: null,
      });
    }
    // Delivery reports Mycroft made on this thread for the batch split out of
    // it: said to the operator, whole (deliveryReport.ts).
    for (const packet of await resultPacketService.findForThreads([threadId]))
      if (packet.source === 'code' && packet.details?.about?.startsWith('delivery_report:'))
        items.push({
          key: `r${packet.id}`,
          at: packet.createdAt,
          kind: 'report',
          voice: 'speaks',
          text: packet.body ?? packet.summary,
          who: 'Delivery report',
        });
    // The operator's own lines are already in the list as entries; a session's
    // record of receiving the same words is not shown a second time.
    const typed = entries.map((e) => e.body.trim());
    const echoes = (text: string) => typed.some((body) => text.includes(body));
    // Who said it, as the thread list names a thread: what it is for and its title.
    const own = { thread_id: row.id, title: row.title, purpose: row.purpose };
    const children = await threadService.findChildren(threadId);
    const childNamed = (title: string) => {
      const child = children.find((c) => c.title === title);
      return child
        ? { thread_id: child.id, title: child.title, purpose: child.purpose }
        : undefined;
    };
    // Questions and progress lines, from this thread and the threads that
    // serve it, where the routing rules show them.
    const [progressRule, questionRule] = await Promise.all([
      routesService.ruleFor('progress'),
      routesService.ruleFor('question'),
    ]);
    const nameOf = (t: ThreadRow) => ({ thread_id: t.id, title: t.title, purpose: t.purpose });
    // The questions are those a line typed here answers (openQuestionsAround):
    // this thread's and those of every thread under it, so none is answered
    // from a list the operator cannot see on screen.
    const deeper: ThreadRow[] = [];
    let level = children;
    for (let depth = 1; depth < QUESTION_DEPTH && level.length > 0; depth++) {
      const next: ThreadRow[] = [];
      for (const t of level) next.push(...(await threadService.findChildren(t.id)));
      deeper.push(...next);
      level = next;
    }
    const near = [{ t: row, own: true }, ...children.map((t) => ({ t, own: false }))];
    const deep = new Set(deeper.map((t) => t.id));
    near.push(...deeper.map((t) => ({ t, own: false })));
    const show = (rule: Parameters<typeof shownIn>[0], own: boolean) =>
      own ? shownIn(rule).thread : shownIn(rule).parent;
    for (const { t, own } of near) {
      if (show(questionRule, own))
        for (const q of await operatorQuestionService.findForThreads([t.id]))
          items.push({
            key: `q${q.id}`,
            at: q.createdAt,
            kind: 'question',
            voice: 'speaks',
            text: q.question,
            who: t.title,
            from: nameOf(t),
            question: questionView(q),
          });
      // What the worker of a piece of the core's work notes as it goes is the
      // core's to read (the work item's note), not said to the operator.
      if (show(progressRule, own) && !deep.has(t.id) && !(row.core && t.kind === 'item')) {
        const ids = (await agentSessionService.findForThreads([t.id])).map((s) => s.id);
        for (const line of await busMessageService.findOfKindFrom(ids, 'progress'))
          items.push({
            key: `g${line.id}`,
            at: line.createdAt,
            kind: 'progress',
            voice: 'speaks',
            text: line.body,
            who: t.title,
            from: nameOf(t),
            brief: true,
          });
      }
    }
    for (const session of await agentSessionService.findForThreads([threadId])) {
      // What the session itself did, call by call, as background: it is how
      // work is seen to be going on between the things it says. A helper's
      // calls are in the helper's own thread.
      for (const call of await sessionEventService.findCommands(session.id, '', RECENT)) {
        const command = readCommand(call);
        items.push({
          key: `c${command.key}`,
          at: command.at,
          kind: 'lifecycle',
          voice: 'background',
          text: `› ${command.name} ${command.summary}`.trim(),
          who: session.title,
        });
      }
      const timeline = await bridgeService.timeline(session.id, RECENT);
      const said = timeline?.items ?? [];
      // The reply it is waiting on an answer to, if any: never drawn short.
      const lastReply =
        session.needs === 'nothing' ? null : said.findLast((i) => i.kind === 'reply')?.key;
      // What each reply answers. The operator's words come first: a reply
      // after them answers them. One of Mycroft's own notices that came in the
      // meantime is answered by the reply after that (a notice sent mid-turn
      // is handed over at the turn's end, and answered in a reply of its own).
      let operatorWaits = false;
      let notices = 0;
      for (const item of said) {
        const fromOperator =
          item.kind === 'prompt' || (item.kind === 'received' && item.peer === 'mycroft');
        if ((fromOperator && echoes(item.text)) || item.kind === 'prompt') {
          operatorWaits = true;
          notices = 0;
          continue;
        }
        if (item.kind === 'received' && item.peer === 'mycroft') notices += 1;
        // A thread this one waited on has finished: what it reported is the
        // result coming back, said to the operator, not background traffic.
        const back =
          item.kind === 'received' && item.peer === 'mycroft' ? reportBack(item.text) : null;
        if (back) {
          const from = childNamed(back.thread);
          items.push({
            key: `s${session.id}-${item.key}`,
            at: item.at,
            kind: 'report',
            voice: 'speaks',
            text: back.report,
            who: back.thread,
            ...(from ? { from } : {}),
          });
          continue;
        }
        const reply = item.kind === 'reply';
        const onNotice = reply && !operatorWaits && notices > 0;
        if (reply && operatorWaits) operatorWaits = false;
        else if (onNotice) notices -= 1;
        items.push({
          key: `s${session.id}-${item.key}`,
          at: item.at,
          kind: item.kind,
          voice: voiceOf(item.kind),
          text: item.text,
          who: item.kind === 'received' || item.kind === 'sent' ? item.peer : session.title,
          ...(reply || item.kind === 'report' ? { from: own } : {}),
          ...(onNotice && item.key !== lastReply ? { brief: true } : {}),
        });
      }
    }
    // A thread split out of this one that has closed shows what it reported
    // here, where its work came back to, whether or not this thread's session
    // was told: an aside, or a plan's step, tells no session (thread 191,
    // 2026-12-27: five pieces finished and none of them showed here).
    for (const child of children)
      if (
        child.closedAt &&
        child.kind === 'work' &&
        !items.some(
          (i) => i.kind === 'report' && (i.from?.thread_id === child.id || i.who === child.title),
        )
      ) {
        const result = await resultOf(child.id).catch(() => null);
        items.push({
          key: `back-${child.id}`,
          at: child.closedAt,
          kind: 'report',
          voice: 'speaks',
          text: result ?? 'It closed without a report.',
          who: child.title,
          from: { thread_id: child.id, title: child.title, purpose: child.purpose },
        });
      }
    items.sort((a, b) => a.at.getTime() - b.at.getTime() || a.key.localeCompare(b.key));
    return { thread: card, items, history: await typedBy(entries) };
  },

  /** A line typed at the prompt. The answer says what Mycroft did with it. */
  /**
   * Set which threads are pinned to the top of the list, in this order. A
   * thread left out is no longer pinned.
   */
  async arrange(pinned: number[], actor: Actor): Promise<ThreadSaid> {
    const order = [...new Set(pinned)];
    const now = await threadService.findPinned();
    for (const t of now)
      if (!order.includes(t.id)) await threadService.update(t.id, { pinOrder: null }, actor);
    for (const [place, id] of order.entries())
      if (now.find((t) => t.id === id)?.pinOrder !== place)
        await threadService.update(id, { pinOrder: place }, actor);
    await threadService.announce(0);
    return said('changed', null, `${order.length} pinned.`);
  },

  /**
   * The operator has looked at these threads. Only one that stopped since it
   * was last looked at is written to, so an open console costs nothing.
   */
  async seen(ids: number[], actor: Actor): Promise<{ seen: number }> {
    let seen = 0;
    for (const id of new Set(ids)) {
      const thread = await threadService.findById(id);
      if (!thread?.stoppedAt) continue;
      if (thread.seenAt && thread.seenAt.getTime() >= thread.stoppedAt.getTime()) continue;
      await threadService.update(id, { seenAt: new Date() }, actor);
      seen += 1;
    }
    if (seen > 0) await threadService.announce(0);
    return { seen };
  },

  /** The notes and queued lines nothing has been done with, oldest first. */
  async kept(): Promise<{ items: KeptItem[] }> {
    const entries = await threadEntryService.findOpenKept();
    const titles = new Map<number, string>();
    for (const id of new Set(entries.flatMap((e) => (e.thread_id === null ? [] : [e.thread_id]))))
      titles.set(id, (await threadService.findById(id))?.title ?? `thread ${id}`);
    return {
      items: entries.map((e) => ({
        id: e.id,
        // Only notes and queued lines are read, so it is one of the two.
        kind: e.kind === 'later' ? 'later' : 'note',
        text: e.body,
        thread_id: e.thread_id,
        thread: e.thread_id === null ? null : (titles.get(e.thread_id) ?? null),
        at: e.createdAt,
      })),
    };
  },

  /**
   * Do something with a kept note or queued line. `start`: one kept with no
   * thread becomes a new thread; one kept on a thread is sent to that thread
   * as its next prompt. `aside`: it is marked dealt with and nothing starts.
   */
  async settleKept(input: KeptSettle, actor: Actor): Promise<ThreadSaid> {
    const entry = await threadEntryService.findById(input.id);
    if (!entry || (entry.kind !== 'note' && entry.kind !== 'later') || entry.doneAt !== null)
      return said('error', entry?.thread_id ?? null, 'That is no longer kept.');
    if (input.do === 'aside') {
      await threadEntryService.update(
        entry.id,
        { doneAt: new Date(), outcome: 'Set aside.' },
        actor,
      );
      await threadService.announce(entry.thread_id ?? 0);
      return said('changed', entry.thread_id, 'Set aside.');
    }
    if (entry.thread_id === null) {
      const started = await startThread(entry.body, actor);
      await threadEntryService.update(
        entry.id,
        { doneAt: new Date(), outcome: 'Sent on as a new thread.' },
        actor,
      );
      return started;
    }
    const target = await threadService.findById(entry.thread_id);
    if (!target || target.closedAt)
      return said('error', entry.thread_id, 'Its thread is closed. Reopen it, or set this aside.');
    if (entry.kind === 'later') {
      // Like /go on the thread, for this line, but it waits for room like any other.
      void launch(target, entry, actor);
      return said('sent', target.id, `Sending on: ${firstTitle(entry.body)}`);
    }
    // A note is kept as a note; what it says goes to the thread as a prompt of its own.
    const prompt = await addEntry(target.id, 'prompt', entry.body, false, actor);
    await threadEntryService.update(
      entry.id,
      { doneAt: new Date(), outcome: 'Sent to the thread as a prompt.' },
      actor,
    );
    void launch(target, prompt, actor);
    return said('sent', target.id, `Sending on: ${firstTitle(entry.body)}`);
  },

  /**
   * Let a notice go, or start a thread from it: the operator's words are the
   * prompt, with the notice beneath them so the session knows what it was about.
   */
  async settleNotice(input: NoticeSettle, actor: Actor): Promise<ThreadSaid> {
    const notice = await noticeService.findById(input.id);
    if (notice?.status !== 'open')
      return said('error', null, 'That notice has already been dealt with.');
    if (input.do === 'dismiss') {
      await noticeService.update(notice.id, { status: 'dismissed', settledAt: new Date() }, actor);
      await threadService.announce(0);
      return said('changed', null, `Dismissed: ${notice.title}`);
    }
    const started = await startThread(
      `${input.text}\n\n---\nAbout Mycroft's notice "${notice.title}":\n\n${notice.body}`,
      actor,
    );
    await noticeService.update(
      notice.id,
      { status: 'started', thread_id: started.thread_id, settledAt: new Date() },
      actor,
    );
    await threadService.announce(0);
    return started;
  },

  async say(input: ThreadSay, actor: Actor): Promise<ThreadSaid> {
    const line = parseLine(input.text);
    if (line.do === 'error') return said('error', input.thread_id, line.message);
    const viaGeneral = input.thread_id === null;

    // Which thread the line is for: the one named, else the one in focus.
    let target: ThreadRow | undefined;
    if (line.to !== null) {
      const recent = await threadService.findRecent(RECENT);
      const open = recent.filter((t) => t.closedAt === null);
      let match = matchByName(line.to, open, (t) => t.title);
      if ('none' in match) match = matchByName(line.to, recent, (t) => t.title);
      if ('none' in match)
        return said('error', input.thread_id, `No thread matches "@${line.to}".`);
      if ('many' in match)
        return said(
          'error',
          input.thread_id,
          `"@${line.to}" fits several threads: ${match.many.map((t) => `${t.title} (@${t.id})`).join(', ')}.`,
        );
      target = match.one;
    } else if (input.thread_id !== null) {
      target = await threadService.findById(input.thread_id);
      if (!target) return said('error', null, 'That thread no longer exists.');
    }

    // Saying anything to a thread answers what Mycroft wanted looked at in it.
    if (target?.attention && line.do !== 'focus') {
      await threadService.update(target.id, { attention: null }, actor);
      target = { ...target, attention: null };
    }

    // Mycroft's own threads only record what it did; nothing is typed into them.
    if (target?.owner === 'mycroft' && line.do !== 'focus')
      return said(
        'error',
        target.id,
        `"${target.title}" is one of Mycroft's own threads. It records what Mycroft did; nothing can be sent to it.`,
      );

    // A helper works inside its session: it can be looked at, not spoken to.
    if (target?.kind === 'helper' && line.do !== 'focus') {
      const parent =
        target.parent_id === null ? undefined : await threadService.findById(target.parent_id);
      return said(
        'error',
        target.id,
        `"${target.title}" is a helper working inside a session, so nothing can be sent to it. Say it to "${parent?.title ?? 'the thread it works for'}".`,
      );
    }

    // The thread a piece of the core's work is done in: the operator talks to
    // the thread it belongs to, where Mycroft passes it on or changes the work.
    if (target?.kind === 'item' && line.do !== 'focus') {
      const parent =
        target.parent_id === null ? undefined : await threadService.findById(target.parent_id);
      return said(
        'error',
        target.id,
        `"${target.title}" is a piece of work Mycroft is running for "${parent?.title ?? 'another thread'}", so nothing can be sent to it. Say it there.`,
      );
    }

    if (line.do === 'focus')
      return target
        ? said('focus', target.id, `On "${target.title}".`)
        : said('error', null, 'Name a thread to focus on.');

    // The operator's ways out, handled here at once, never queued behind the
    // thread's other work and never handed to its session (thread 233,
    // 2026-12-28): /stop, /clear and /delete.
    // In a thread Mycroft's core speaks for, a stop is the core's to carry
    // out and to answer in its own words: the line goes to it as typed
    // ("stop", "wait", "hold on", "halt", /stop), and is recorded as a turn.
    if (line.do === 'stop' && target?.core && !target.closedAt && coreLine) {
      const typed = input.text.trim().replace(/^@\S+\s*/, '');
      heardByCore(target, await addEntry(target.id, 'prompt', typed, viaGeneral, actor), actor);
      return said('sent', target.id, 'Mycroft is reading it.');
    }

    if (line.do === 'stop' || line.do === 'clear' || line.do === 'delete') {
      if (!target)
        return said('error', null, `/${line.do} needs a thread: focus one, or use @name.`);
      if (line.do === 'stop') {
        const out = stoppedText(target.title, await stopTree(target, actor));
        await addEntry(target.id, 'prompt', input.text.trim(), viaGeneral, actor).then((e) =>
          threadEntryService.update(e.id, { outcome: out, doneAt: new Date() }, actor),
        );
        await touch(target.id, actor);
        return said('changed', target.id, out);
      }
      if (line.do === 'clear') {
        const ended = await endSessions([target.id], actor, false);
        const out = `Cleared "${target.title}": ${ended > 0 ? 'its session has ended, and ' : ''}your next line starts a new session that carries nothing over from before.`;
        const e = await addEntry(target.id, 'prompt', '/clear', viaGeneral, actor);
        await threadEntryService.update(e.id, { outcome: out, doneAt: new Date() }, actor);
        await touch(target.id, actor);
        return said('changed', target.id, out);
      }
      if (target.owner !== 'operator')
        return said('error', target.id, 'Only your own threads can be deleted.');
      if ('sure' in line && line.sure) {
        const removed = await deleteTree(target, actor);
        await threadService.announce(0);
        return said(
          'changed',
          null,
          `Deleted "${target.title}"${removed > 1 ? ` and the ${removed - 1} thread${removed === 2 ? '' : 's'} under it` : ''}, with their history.`,
        );
      }
      // Asked first, in the yellow box, with what would be lost.
      if (!deleteAsker)
        return said('error', target.id, `Say /delete yes to delete "${target.title}".`);
      await deleteAsker(target, actor);
      return said(
        'changed',
        target.id,
        `Deleting "${target.title}" needs your yes: it is asked in the yellow box below.`,
      );
    }

    // A thread Mycroft's core speaks for: the line goes to the core, never to
    // a session (core/core.service.ts). /new and a closed thread go on as ever.
    if (line.do === 'prompt' && !line.fresh && target?.core && !target.closedAt && coreLine) {
      heardByCore(target, await addEntry(target.id, 'prompt', line.text, viaGeneral, actor), actor);
      return said('sent', target.id, 'Mycroft is reading it.');
    }

    if (line.do === 'prompt') {
      // /new, or a slash command meant for a session, starts a thread at once.
      // Anything else typed with no thread in focus is said to Mycroft.
      if (line.fresh || (!target && line.text.startsWith('/')))
        return startThread(line.text, actor, input.model);
      if (!target) return hearGeneral(line.text, actor, input.model);
      if (target.closedAt) {
        const parent =
          target.parent_id === null ? null : await threadService.findById(target.parent_id);
        const goes = closedPrompt(target, parent ?? null, line.text);
        if ('refused' in goes) return said('error', target.id, goes.refused);
        const to = parent as ThreadRow;
        void launch(to, await addEntry(to.id, 'prompt', goes.text, viaGeneral, actor), actor);
        return said('sent', to.id, goes.said);
      }
      // A suggestion to split that was showing as this was sent was not taken.
      for (const nudge of await threadNudgeService.findPending([target.id]))
        if (nudge.source === 'typing')
          await threadNudgeService.update(nudge.id, { outcome: 'ignored' }, actor);
      const entry = await addEntry(target.id, 'prompt', line.text, viaGeneral, actor);
      // Typed after a stop: this thread may run again (threads under it stay stopped).
      resume(target.id);
      // Being handled from here: until it is handed on or answered it is not
      // "not handed to a session" (the operator, 2026-12-28: needs you and
      // "use /go" showed while Mycroft was still reading his line).
      handling.add(entry.id);
      try {
        // He says he merged something: Mycroft looks at the repos now rather
        // than at its next round, so the thread's delivery and plan catch up.
        if (/\bmerged?\b/i.test(line.text)) void mergeRelayService.check().catch(() => undefined);
        // Questions waiting on the operator here or in a thread under it: the
        // line answers them, by number, and Mycroft carries the answer out
        // (questions.service), rather than handing the words to this thread's
        // session as a prompt (thread 205, 2026-12-27).
        const open = await openQuestionsAround(target);
        // Asked where things stand: Mycroft says so itself, at once, from what it
        // has on record (standing.ts), and the line still goes on to the session.
        const statusAsk = asksForStatus(line.text);
        if (statusAsk) {
          // Settled first, so the line itself reads neither as waiting on the
          // operator nor as starting a session in its own answer.
          await threadEntryService.update(entry.id, { doneAt: new Date() }, actor);
          const standing = await standingOf(target, open, actor);
          // Never only that: the line always goes on to the session as well, so
          // nothing he types stops at Mycroft's account (the operator,
          // 2026-12-28: "it just gives me the list then nothing happens").
          await threadEntryService.update(entry.id, { outcome: standing }, actor);
          void launch(
            target,
            entry,
            actor,
            false,
            `${standing}\n\nYour line has gone to its session too:`,
          );
          return said(
            'sent',
            target.id,
            `Where "${target.title}" stands is in the thread, and your line has gone to its session.`,
          );
        }
        if (open.length > 0 && typedAnswer) {
          const routed = routeTyped(line.text, open);
          if ('pass' in routed) {
            // Not an answer: it goes on as it would with nothing open, and the
            // reply says what still waits, so a question is never swallowed.
            const desk = await viaDesk(target, entry, actor, open);
            return said(
              'sent',
              target.id,
              `${desk ?? `Sent to "${target.title}".`}\n\n${routed.pass}`,
            );
          }
          let out: string;
          if ('list' in routed) out = routed.list;
          else {
            const answers = 'many' in routed ? routed.many : [routed];
            const lines: string[] = [];
            for (const a of answers) {
              const asked = open.find((q) => q.id === a.to);
              const n = open.findIndex((q) => q.id === a.to) + 1;
              lines.push(
                `${answers.length > 1 ? `${n}. ` : ''}Answered ${asked?.where ? `the question in "${asked.where}"` : 'the question'} "${firstTitle(asked?.question ?? '')}"${a.option ? ` with option ${a.option}` : ''}. ${await typedAnswer(a.to, a.option, a.text, actor)}`,
              );
            }
            out = lines.join('\n');
            // Questions from a session's closing words here give way to his line,
            // as they do when a line goes to the session (launch).
            const answered = new Set(answers.map((a) => a.to));
            for (const q of await operatorQuestionService.findOpenForThread(target.id))
              if (fromReply(q) && !answered.has(q.id))
                await operatorQuestionService.update(
                  q.id,
                  {
                    status: 'withdrawn',
                    outcome: 'Your line answered its other question instead.',
                  },
                  actor,
                );
          }
          await threadEntryService.update(entry.id, { outcome: out, doneAt: new Date() }, actor);
          await touch(target.id, actor);
          return said('sent', target.id, out);
        }
        // Answers by number with nothing left open: typed from an older list,
        // after the cards were answered. Say they are done; do not pass them on.
        if (looksLikeAnswers(line.text)) {
          const done = await answeredAround(target);
          if (done.length > 0) {
            const out = alreadyAnswered(done);
            await threadEntryService.update(entry.id, { outcome: out, doneAt: new Date() }, actor);
            await touch(target.id, actor);
            return said('sent', target.id, out);
          }
        }
        const desk = await viaDesk(target, entry, actor, open);
        return said('sent', target.id, desk ?? `Sent to "${target.title}".`);
      } finally {
        handling.delete(entry.id);
      }
    }

    if (line.do === 'split') {
      if (!target)
        return said(
          'error',
          null,
          `/${line.relation === 'blocking' ? 'split' : 'aside'} splits a thread out of the one in focus: focus one, or use @name. /new starts one on its own.`,
        );
      if (target.closedAt)
        return said('error', target.id, `"${target.title}" is closed. Say /reopen first.`);
      const child = await splitOff(
        target,
        {
          relation: line.relation,
          by: 'operator',
          why: line.text,
          title: null,
          prompt: line.text,
          carried: [],
        },
        actor,
      );
      return said(
        'focus',
        child.id,
        `Split out of "${target.title}" as a new thread${line.relation === 'blocking' ? ', which it now waits on' : ' it does not wait on'}.`,
      );
    }

    if (line.do === 'relate') {
      if (!target || target.parent_id === null)
        return said(
          'error',
          target?.id ?? null,
          `/${line.relation === 'blocking' ? 'split' : 'aside'} needs some text after it, unless the thread in focus split out of another.`,
        );
      await threadService.update(target.id, { relation: line.relation }, actor);
      await touch(target.id, actor);
      await touch(target.parent_id, actor);
      const parent = await threadService.findById(target.parent_id);
      return said(
        'changed',
        target.id,
        line.relation === 'blocking'
          ? `"${parent?.title ?? 'Its parent'}" now waits on this thread.`
          : `"${parent?.title ?? 'Its parent'}" no longer waits on this thread.`,
      );
    }

    if (line.do === 'note' || line.do === 'later') {
      await addEntry(target?.id ?? null, line.do, line.text, viaGeneral, actor);
      const where = target ? ` on "${target.title}"` : '';
      return line.do === 'note'
        ? said('noted', target?.id ?? null, `Noted${where}. Nothing was started.`)
        : said('queued', target?.id ?? null, `Queued${where}. Say /go to send it on.`);
    }

    if (line.do === 'go') {
      if (!target) {
        // On the general line, the oldest queued line becomes a new thread.
        const next = (await threadEntryService.findGeneral(RECENT)).find(
          (e) => e.thread_id === null && e.kind === 'later' && e.doneAt === null,
        );
        if (!next) return said('error', null, 'Nothing is queued on the general line.');
        const started = await startThread(next.body, actor);
        await threadEntryService.update(
          next.id,
          { doneAt: new Date(), outcome: 'Sent on as a new thread.' },
          actor,
        );
        return started;
      }
      const next = (await threadEntryService.findForThreads([target.id])).find(
        (e) =>
          e.doneAt === null && e.kind !== 'note' && !launching.has(e.id) && !handling.has(e.id),
      );
      // Past the token limit, the work and what it starts next are let carry on.
      const to = await limitsService.carryOn(target, actor).catch(() => null);
      const further = to
        ? ` The token limit asks again at ${to.toLocaleString('en-GB')} tokens.`
        : '';
      if (next) void launch(target, next, actor, true);
      // The pieces of work Mycroft runs for the thread that a limit holds start too.
      const pieces = heldWork ? await heldWork(target).catch(() => []) : [];
      if (!next && pieces.length === 0)
        return said(
          to ? 'changed' : 'error',
          target.id,
          to
            ? `"${target.title}" may carry on.${further}`
            : `Nothing is waiting on "${target.title}".`,
        );
      const started = pieces.length > 0 ? `Started: ${pieces.join('; ')}.` : '';
      return said(
        'sent',
        target.id,
        [next ? `Sending on: ${firstTitle(next.body)}.` : '', started, further.trim()]
          .filter(Boolean)
          .join(' '),
      );
    }

    // Stop what the thread's session is doing and start it again on this:
    // the operator's word goes ahead of whatever it was in the middle of.
    if (line.do === 'interrupt') {
      if (!target)
        return said('error', null, '/interrupt needs a thread: focus one, or use @name.');
      if (target.closedAt)
        return said('error', target.id, `"${target.title}" is closed. Say /reopen first.`);
      const sessions = await agentSessionService.findForThreads([target.id]);
      const live = [...sessions].reverse().find((s) => s.state !== 'ended');
      const entry = line.text
        ? await addEntry(target.id, 'prompt', line.text, viaGeneral, actor)
        : null;
      if (!live) {
        // Nothing is running to stop: the words go in as any line does.
        if (!entry) return said('error', target.id, `Nothing is running in "${target.title}".`);
        void launch(target, entry, actor);
        return said('sent', target.id, `Nothing was running in "${target.title}"; sent.`);
      }
      const { how, outcome } = await interruptSession(live.id, entry, line.text || null, actor);
      await touch(target.id, actor);
      return said(how === 'failed' || how === 'not_ours' ? 'error' : 'sent', target.id, outcome);
    }

    // What is left changes the thread itself, so it needs one.
    if (!target) return said('error', null, `/${line.do} needs a thread: focus one, or use @name.`);

    if (line.do === 'purpose') {
      const none = line.text.trim().toLowerCase() === 'none';
      const purpose = readPurpose(line.text);
      if (!purpose && !none)
        return said(
          'error',
          target.id,
          `"${line.text}" is not a purpose. Use one of: ${AGENT_PURPOSE.join(', ')}, or none.`,
        );
      await threadService.update(target.id, { purpose }, actor);
      // Its sessions carry the thread's purpose, unless one was given its own.
      for (const session of await agentSessionService.findForThreads([target.id]))
        if (!session.archived && session.purpose === target.purpose && session.purpose !== purpose)
          await agentSessionService.update(session.id, { purpose }, actor);
      await touch(target.id, actor);
      return said(
        'changed',
        target.id,
        purpose
          ? `"${target.title}" is ${purpose}: ${PURPOSE_MEANS[purpose]}.`
          : `"${target.title}" no longer says what it is for.`,
      );
    }

    if (line.do === 'model') {
      const wanted = line.text.toLowerCase();
      const options = await modelOptionService.findEnabled();
      const option = options.find((o) => o.name.toLowerCase() === wanted);
      if (!option && wanted !== SESSION_MODEL_DEFAULT)
        return said(
          'error',
          target.id,
          `No model called "${line.text}" is enabled. Use one of: ${options.map((o) => o.name).join(', ')}, or default.`,
        );
      await threadService.update(target.id, { model: option?.name ?? null }, actor);
      await touch(target.id, actor);
      return said(
        'changed',
        target.id,
        `"${target.title}" starts its next session on ${option?.name ?? 'the default model'}. A session already running keeps the model it has.`,
      );
    }

    if (line.do === 'pin' || line.do === 'unpin') {
      const pinned = (await threadService.findPinned())
        .map((t) => t.id)
        .filter((id) => id !== target.id);
      if (line.do === 'pin')
        pinned.splice(line.at === null ? pinned.length : line.at - 1, 0, target.id);
      await threadsService.arrange(pinned, actor);
      return said(
        'changed',
        target.id,
        line.do === 'pin'
          ? `Pinned "${target.title}", ${pinned.indexOf(target.id) + 1} of ${pinned.length}.`
          : `"${target.title}" is no longer pinned.`,
      );
    }

    if (line.do === 'retitle') {
      const prompts = (await threadEntryService.findForThreads([target.id]))
        .filter((e) => e.kind === 'prompt')
        .slice(-RETITLE_PROMPTS);
      if (prompts.length === 0)
        return said(
          'error',
          target.id,
          `Nothing has been asked in "${target.title}" to name it from.`,
        );
      const answer = await forThread(target.id, () =>
        titleThread({
          text: prompts.map((e) => e.body).join('\n\n'),
          projects: [],
          latest: true,
        }),
      );
      if (!answer.ok) return said('error', target.id, `Could not name it: ${answer.out}`);
      // Kept as the operator's own choice of name, since they asked for it.
      await threadService.update(target.id, { title: answer.title, titledByOperator: true }, actor);
      await touch(target.id, actor);
      return said('changed', target.id, `Renamed "${target.title}" to "${answer.title}".`);
    }

    if (line.do === 'title') {
      const title = line.text.slice(0, 80);
      await threadService.update(target.id, { title, titledByOperator: true }, actor);
      await touch(target.id, actor);
      return said('changed', target.id, `Renamed to "${title}".`);
    }

    if (line.do === 'project') {
      const match = matchByName(line.text, await projectService.findAll(), (p) => p.name);
      if ('none' in match) return said('error', target.id, `No project matches "${line.text}".`);
      if ('many' in match)
        return said(
          'error',
          target.id,
          `"${line.text}" fits several projects: ${match.many.map((p) => p.name).join(', ')}.`,
        );
      const moved =
        (await threadService.update(target.id, { project_id: match.one.id }, actor)) ?? target;
      // The operator's word on where a thread belongs, kept as a link that says so.
      await projectLinksService.add(target.id, match.one.id, 'operator', actor);
      void projectLinksService.learn(target.id, match.one.id, actor);
      await touch(target.id, actor);
      const entries = await threadEntryService.findForThreads([target.id]);
      const waiting = entries.filter(
        (e) =>
          e.kind === 'prompt' && e.doneAt === null && !launching.has(e.id) && !handling.has(e.id),
      );
      // One at a time: the first starts the session the rest are sent to.
      void (async () => {
        for (const entry of waiting) await launch(moved, entry, actor);
      })();
      const live = (await agentSessionService.findForThreads([target.id])).some(
        (s) => s.state !== 'ended',
      );
      return said(
        'changed',
        target.id,
        `"${target.title}" now works in ${match.one.name}.${live ? ' Its running session stays where it is; the next one starts there.' : ''}`,
      );
    }

    // The thread and everything under it, closed together (the operator,
    // 2026-12-30: a finished parent and its children leave the list in one
    // go, with their history kept). The thread first, so a plan it holds
    // stops before the threads of its steps close.
    if (line.do === 'close') {
      const tree = await treeOf(target);
      const open = tree.filter((t) => t.closedAt === null);
      if (open.length === 0)
        return said(
          'error',
          target.id,
          `"${target.title}"${tree.length > 1 ? ' and everything under it are' : ' is'} closed already.`,
        );
      const within = new Set(tree.map((t) => t.id));
      // Sessions end first, so none is at work when the thread it waits on closes.
      const ended = await endSessions([...within], actor, true);
      for (const t of open)
        await closeThread(
          t,
          actor,
          'the operator',
          t.parent_id === null || !within.has(t.parent_id),
        );
      const under = open.filter((t) => t.id !== target.id).length;
      return said(
        'changed',
        target.id,
        [
          `Closed "${target.title}"${under > 0 ? ` and the ${under} open thread${under === 1 ? '' : 's'} under it` : ''}.`,
          ended > 0 ? `Ended ${ended} session${ended === 1 ? '' : 's'}.` : '',
          `Nothing is deleted: ${under > 0 ? 'their' : 'its'} history is kept.`,
        ]
          .filter(Boolean)
          .join(' '),
      );
    }

    if (line.do === 'done') {
      const waitsOn = (await threadService.findChildren(target.id)).filter(
        (c) => c.relation === 'blocking' && c.closedAt === null,
      );
      if (waitsOn.length > 0 && !line.anyway)
        return said(
          'error',
          target.id,
          `"${target.title}" still waits on ${waitsOn.map((c) => `"${c.title}"`).join(', ')}. Say /done anyway to close it regardless.`,
        );
      await closeThread(target, actor, 'the operator');
      // Closed means stopped: its sessions end now, not when their turn ends.
      const ended = await endSessions([target.id], actor, true);
      return said(
        'changed',
        target.id,
        `Closed "${target.title}".${ended > 0 ? ` Ended ${ended === 1 ? 'its session' : `its ${ended} sessions`}.` : ''}`,
      );
    }

    await threadService.update(target.id, { closedAt: null }, actor);
    await touch(target.id, actor);
    return said('changed', target.id, `Reopened "${target.title}".`);
  },
};
