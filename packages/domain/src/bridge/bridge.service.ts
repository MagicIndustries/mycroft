import { readTurnEnd } from '../agentSession/transcriptEnd.js';
import { readContext, readUsage } from '../agentSession/transcriptUsage.js';
import { sessionReplacementService } from '../sessionReplacement/sessionReplacement.service.js';
import { threadService } from '../thread/thread.service.js';
import { threadNudgeService } from '../threadNudge/threadNudge.service.js';
import { noteOwn } from '../orchestrator/own.js';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createSystemActor, type Actor } from '@hodor/core';
import type {
  BridgeHookBody,
  BridgeHookResult,
  BridgeNote,
  BridgeReport,
  BridgeSend,
  BridgeSendResult,
  BridgeSession,
} from '@app/shared/bridge/bridge.schemas.js';
import {
  SESSION_MODEL_AUTO,
  SESSION_MODEL_DEFAULT,
} from '@app/shared/agentSession/agentSession.constants.js';
import type {
  SessionStart,
  SessionStartResult,
  SessionTimeline,
} from '@app/shared/agentSession/agentSession.schemas.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { quotaService } from '../quota/quota.service.js';
import { helpersService } from '../threads/helpers.service.js';
import { isRateLimit } from '../quota/quota.js';
import type {
  AgentPurpose,
  AgentStartedBy,
} from '@app/shared/agentSession/agentSession.constants.js';
import { approvalService, summarise } from '../approval/approval.service.js';
import { riskService } from '../risk/risk.service.js';
import { authService } from '../auth/auth.service.js';
import { busMessageService } from '../busMessage/busMessage.service.js';
import { operatorQuestionService } from '../operatorQuestion/operatorQuestion.service.js';
import { handoverService } from '../handover/handover.service.js';
import { harnessService } from '../harness/harness.service.js';
import { parkedItemService } from '../parkedItem/parkedItem.service.js';
import type { Bus } from '../harness/tools.js';
import { modelOptionService } from '../modelOption/modelOption.service.js';
import { alerts } from '#providers';
import { instructionsService } from '../instructions/instructions.service.js';
import { projectService } from '../project/project.service.js';
import { projectFolderService } from '../projectFolder/projectFolder.service.js';
import { routingService } from '../routing/routing.service.js';
import { sessionEventService } from '../sessionEvent/sessionEvent.service.js';
import { accountService } from '../account/account.service.js';
import { claudeCode } from './claudeCode.js';
import { projectsHome, unlinked } from './linkedProjects.js';
import { jobLeftRunning, listed, onOwnJob, onTurn } from './listed.js';
import { codeBlock } from '../risk/risk.service.js';
import { describeAction } from '../risk/riskAnalyzer.js';
import type { Delivery } from '../messaging/routes.js';
import type { BusMessageKind } from '@app/shared/busMessage/busMessage.constants.js';
import { harnessNotice, promptKind } from './promptKind.js';
import { awaitsFirstPrompt, FIRST_PROMPT_WAIT_MS } from './firstPrompt.js';
import { forThread } from '../ownCall/context.js';
import { mycroftHome } from '../home.js';
import { makeToldMycroft, type ToldListener } from './toldMycroft.js';

type Session = NonNullable<Awaited<ReturnType<typeof agentSessionService.findById>>>;

// PLACEHOLDER, not measured: how long a session that is waiting on a reply is
// kept at the end of its turn before it is let go idle. It only has to stay
// under the Stop hook's own timeout (120s in the plugin). Replace it with a
// figure taken from real reply times once the event log has some.
const HOLD_MS = 25_000;

// A restarted session begins its turn before its bus tools have reconnected
// (seen 2026-12-10: the tools arrive a second or two into the turn), and a
// quick model concludes they are gone. Two defences: the session's start-up
// hook is held until its tools say hello (below), and the wake-up prompt says
// what to do if they are still not there.
const AFTER_RESTART =
  'This session was just restarted to receive this. The mycroft bus tools reconnect a moment after a restart: if send_message or report_result are not available yet, look for them with ToolSearch, and try once more after a short pause, before concluding they are missing.';

// Said with a message handed over at a tool call, in the middle of a turn.
const MID_TURN =
  'This reached you in the middle of your turn, after your last tool call. Take it in now: if it changes what you are doing, change course; if it asks for something separate, bring what you are doing to a sensible stopping point or carry both, as fits. Say in a few words what you will do about it with note_progress.';

// Said when the operator interrupted the session to give it this.
// Stopping the process does not stop a shell it started in the background: a
// `sleep 600` left by the session outlived the stop in the trial of
// 2026-12-27. So the session is told such a job may still be running, cut
// loose from it, and to look before starting it again.
const INTERRUPTED = `The operator interrupted your previous turn to give you this. What you were doing was stopped part way. A job you had started in the background may still be running, but you will no longer hear when it ends: look for it before starting it again or relying on its result. Check where the stopped work stands, and put this first. ${AFTER_RESTART}`;

// Said once to a session as it starts. It asks for one short tool call inside
// turns the session is running anyway, which is the whole cost of a handover
// line in the session's own words.
// Said to a background session whose request for permission nobody answered
// while it was held.
const UNANSWERED =
  'Nobody answered this request from the Mycroft console in the time it is held, so it was not run. Do not wait for it, and do not ask for the same thing again in another form. Carry on if the work can be done without it. If it cannot, hand back now, saying exactly what you need allowed and why.';

const NOTE_HINT =
  'This session is on the Mycroft bus. When you finish a piece of work or are about to stop, call the mycroft note_progress tool with one line saying where the work stands. Keep it to one line; skip it for trivial turns.';

// Bus tools that have said hello, by external session id, and start-up hooks
// waiting for that hello. PLACEHOLDER, not measured: TOOLS_WAIT_MS caps the
// wait so a session whose tools never connect still starts; it must stay under
// the plugin's SessionStart hook timeout. Replace it from observed connect times.
const TOOLS_WAIT_MS = 10_000;
// SessionStart sources that mean "an existing conversation, new process". A
// background resume reports `fork` (seen 2026-12-10, Claude Code 2.1.341).
const RESTARTED = new Set(['resume', 'fork']);
const connected = new Set<string>();
const awaitingTools = new Map<string, () => void>();

function toolsConnected(externalId: string): Promise<void> {
  if (connected.has(externalId)) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(done, TOOLS_WAIT_MS);
    function done() {
      clearTimeout(timer);
      awaitingTools.delete(externalId);
      resolve();
    }
    awaitingTools.set(externalId, done);
  });
}

// PLACEHOLDER, not measured: how long after a session's process starts its
// bus tools may take to say hello before the session is marked as having none.
// Connecting has been seen to take well under a second; replace this from
// observed times.
const TOOLS_MISSING_AFTER_MS = 45_000;
export const TOOLS_MISSING =
  "Mycroft's tools did not connect in this session, so it cannot report back, send messages or ask for a split. Send it any prompt: Mycroft restarts it, which connects them again.";

/**
 * A session without its bus tools looks healthy and quietly cannot report, so
 * it is put in front of the operator. Seen 2026-12-15: a broken Node left two
 * sessions working with no way to hand their results back, and nothing said so.
 */
function watchForTools(sessionId: number, externalId: string, actor: Actor): void {
  setTimeout(() => {
    if (connected.has(externalId)) return;
    void (async () => {
      const now = await agentSessionService.findById(sessionId);
      // Ended, or restarted under a new id (which is watched in its own right).
      if (!now || now.state === 'ended' || now.externalId !== externalId) return;
      await agentSessionService.update(
        sessionId,
        { needs: 'failure', needsNote: TOOLS_MISSING },
        actor,
      );
      await agentSessionService.announce(sessionId);
    })().catch(() => undefined);
  }, TOOLS_MISSING_AFTER_MS).unref();
}

// PLACEHOLDER, not measured: how long a session may sit finished, with nothing
// waiting on it, before Mycroft puts it to sleep. It was 20 seconds, so nearly
// every line the operator sent found its session asleep and waited for it to
// be started again (thread 205, 2026-12-27: "I keep waiting on things like
// this"). Five minutes matches how long the model's prompt cache stays warm,
// after which a restart costs the same as a reply would. Replace it from how
// soon after a turn ends the next line usually comes.
const IDLE_CLOSE_AFTER_MS = 5 * 60_000;

/**
 * Put a finished session to sleep when nothing is holding it for more work.
 * Only a session working for a thread that another session proposed: a thread
 * the operator started, split or took from a suggestion is theirs, and neither
 * it nor its session is ever closed for them. Asleep is not gone: its process
 * is stopped, and it is started again from its own conversation the next time
 * something is sent to it.
 */
// What else wants to know that a session was put to sleep. The threads code
// asks to be told, so this file need not know what a finished thread means.
const sleepHandlers: ((session: Session) => Promise<void>)[] = [];
// Told when a session's process ends by itself and no fresh session is taking
// over from it: whatever it left waiting on the operator has nobody to go to.
const goneHandlers: ((session: Session, actor: Actor) => Promise<void>)[] = [];

/**
 * Put this session to sleep if it has finished and nothing holds it for more
 * work. `idleFor` is how long it must have sat finished first.
 */
// How often, at most, open screens are told a session made a tool call. A
// display choice: often enough that work is seen to move, seldom enough that a
// session making many calls a second does not have every screen refetch for
// each. The last call in a burst is always told.
const SHOW_WORK_EVERY_MS = 2000;
const shown = new Map<number, { at: number; later: ReturnType<typeof setTimeout> | null }>();
function showWork(sessionId: number): void {
  const now = Date.now();
  const last = shown.get(sessionId) ?? { at: 0, later: null };
  if (last.later) return;
  const wait = last.at + SHOW_WORK_EVERY_MS - now;
  if (wait <= 0) {
    shown.set(sessionId, { at: now, later: null });
    void agentSessionService.announce(sessionId);
    return;
  }
  shown.set(sessionId, {
    at: last.at,
    later: setTimeout(() => {
      shown.set(sessionId, { at: Date.now(), later: null });
      void agentSessionService.announce(sessionId);
    }, wait),
  });
}

/** Read what a session has used so far from its own record, and keep it. Never throws. */
async function countTokens(id: number, cwd: string, externalId: string, actor: Actor) {
  try {
    const use = await readUsage(cwd, externalId);
    const context = await readContext(cwd, externalId);
    if (use)
      await agentSessionService.update(
        id,
        {
          tokensInput: use.input,
          tokensCacheWrite: use.cacheWrite,
          tokensCacheRead: use.cacheRead,
          tokensOutput: use.output,
          modelCalls: use.calls,
          ...(context ? { contextTokens: context.last } : {}),
        },
        actor,
      );
    // A session that took over from a longer one: how big its start was, kept
    // with the replacement as evidence for the limit.
    if (context?.first) await sessionReplacementService.firstCallSeen(id, context.first, actor);
  } catch {
    // The count is a reading, not the work; the next turn reads it again.
  }
}

/**
 * Whether a session is the worker of one piece of work of Mycroft's core
 * (core/worker.ts): its thread is a work item's own (kind `item`). Such a
 * session is started fresh from its order and ended when its piece is done.
 * It is never put to sleep, woken, restarted from its conversation or
 * replaced, and what becomes of it is the core's to decide, so everything
 * here that does those things leaves it alone.
 */
async function forWorkItem(session: Pick<Session, 'thread_id'>): Promise<boolean> {
  if (session.thread_id === null) return false;
  return (await threadService.findById(session.thread_id))?.kind === 'item';
}
// The core asks to be told when a worker's turn ends, and may answer with
// something that keeps the turn going (it has not handed its work back), and
// when a worker's process ends. Registered, so this file never imports the core.
let workTurnEnded: ((session: Session, said: string | null) => Promise<string | null>) | null =
  null;
let workGone: ((session: Session) => Promise<void>) | null = null;
// Told when a session sends Mycroft itself a message (send_message to
// "mycroft"): until this, such a message was stored and nothing read it, so a
// session that said "ready to merge" waited on Mycroft for good. The core
// listens for its workers', and the done gate for every other thread's.
// Registered, so this file imports neither.
// Such a message is stored as waiting and marked as read once they have
// finished with it, so one that arrived as the server went down is found
// still waiting when it starts, and handed over then (toldMycroft.ts).
const toldMycroft = makeToldMycroft<Session>({
  markRead: async (id) => busMessageService.markDelivered([id], await systemActor()),
  findUnread: () => busMessageService.findUnreadToMycroft(),
  sessionOf: (id) => agentSessionService.findById(id),
  failed: (id, error) => console.error('a message to Mycroft could not be acted on', id, error),
});

/**
 * The thread of a finished session that nothing holds for more work, or null
 * when something does: it asked a question, it needs something, a thread it
 * waits on is still open, or its thread is the operator's own to close.
 */
async function nothingHolds(session: Session) {
  if (
    session.launch !== 'background' ||
    session.thread_id === null ||
    session.awaitingReply ||
    session.needs !== 'nothing'
  )
    return null;
  const thread = await threadService.findById(session.thread_id);
  if (thread?.owner !== 'operator') return null;
  // A closed thread has nothing left to hold a session for, whoever started
  // it. An open one is left alone unless another session proposed it.
  if (thread.closedAt === null) {
    if (thread.splitBy !== 'session') return null;
    // Held for more work: a thread it waits on is still open, or something it
    // proposed is still waiting on the operator.
    const waitsOn = (await threadService.findChildren(thread.id)).some(
      (c) => c.relation === 'blocking' && c.closedAt === null,
    );
    const proposed = (await threadNudgeService.findPending([thread.id])).length > 0;
    if (waitsOn || proposed) return null;
  }
  return thread;
}

// A display choice, not a measurement: how many of a session's newest events
// are read for a job left running; a turn's own calls come well within it.
export const JOB_EVENTS = 80;

async function sleepIfDone(sessionId: number, actor: Actor, idleFor: number): Promise<void> {
  const session = await agentSessionService.findById(sessionId);
  if (session?.state !== 'idle' || Date.now() - (session.stateSince?.getTime() ?? 0) < idleFor)
    return;
  if (await forWorkItem(session)) return;
  const thread = await nothingHolds(session);
  if (!thread) return;
  // Not while it waits on a job it started: stopped, it would never hear the
  // job end (its shell outlives the stop; the turn that reports it does not).
  if (jobLeftRunning(await sessionEventService.findLatestForSession(sessionId, JOB_EVENTS))) return;
  if (!(await claudeCode.stop(session.externalId, await quotaService.folderOf(session)))) return;
  await agentSessionService.update(sessionId, { state: 'ended', asleep: true }, actor);
  await agentSessionService.announce(sessionId);
  await threadService.announce(thread.id);
  void noteOwn({
    kind: 'close_session',
    thread_id: thread.id,
    session_id: sessionId,
    summary:
      thread.closedAt === null
        ? `Put the session ${session.title} to sleep: it had finished and nothing was waiting on it`
        : `Put the session ${session.title} to sleep: its thread is closed`,
  });
  for (const told of sleepHandlers) await told(session).catch(() => undefined);
}

function watchIdle(sessionId: number, actor: Actor): void {
  setTimeout(() => {
    void sleepIfDone(sessionId, actor, IDLE_CLOSE_AFTER_MS - 2_000).catch(() => undefined);
  }, IDLE_CLOSE_AFTER_MS).unref();
}

// Sessions parked at the end of a turn, waiting for mail. Held in this process:
// a held session's HTTP request is open against THIS server, so the map cannot
// be shared. Splitting the node surface across processes means routing a
// session's hooks and its mail to the same one.
const held = new Map<number, (result: BridgeHookResult) => void>();

// Machines are not users, so their writes are the System user's (data rules).
let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

const str = (value: unknown) => (typeof value === 'string' && value.length > 0 ? value : undefined);

// A display choice, not a measured figure: enough of a command or a path to
// know it by in a list.
const TOOL_INPUT_KEPT = 500;

/** What is kept of a tool call: which tool, who called it, and its input cut short. */
export function toolCall(body: BridgeHookBody): Record<string, unknown> {
  const input = (body['tool_input'] ?? {}) as Record<string, unknown>;
  const kept: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input))
    kept[key] =
      typeof value === 'string'
        ? value.slice(0, TOOL_INPUT_KEPT)
        : typeof value === 'number' || typeof value === 'boolean'
          ? value
          : undefined;
  return {
    session_id: body['session_id'],
    agent_id: body['agent_id'],
    agent_type: body['agent_type'],
    tool_name: body['tool_name'],
    tool_use_id: body['tool_use_id'],
    cwd: body['cwd'],
    tool_input: kept,
  };
}

async function render(messages: Awaited<ReturnType<typeof busMessageService.findQueuedFor>>) {
  const parts: string[] = [];
  for (const message of messages) {
    const from = message.fromSession_id
      ? (await agentSessionService.findById(message.fromSession_id))?.title
      : undefined;
    parts.push(
      `<mycroft-message from="${from ?? 'mycroft'}">\n${message.body}\n</mycroft-message>`,
    );
  }
  return `${parts.join('\n')}\nThis arrived over the Mycroft bus. Act on it; if the sender needs an answer, reply with the mycroft send_message tool.`;
}

/** Hand a session its waiting mail: returns the text to inject, or null when there is none. */
/**
 * Hand a session its waiting mail: returns the text to inject, or null when
 * there is none. `withKept` also hands over what was kept for its next turn:
 * at the start of a turn, not at its end, where handing it over would only
 * make the turn run on.
 */
async function take(session: Session, actor: Actor, withKept = false): Promise<string | null> {
  const messages = withKept
    ? await busMessageService.findWaitingFor(session.id)
    : await busMessageService.findQueuedFor(session.id);
  if (messages.length === 0) return null;
  const text = await render(messages);
  await busMessageService.markDelivered(
    messages.map((m) => m.id),
    actor,
  );
  if (session.awaitingReply)
    await agentSessionService.update(session.id, { awaitingReply: false }, actor);
  return text;
}

// Sessions Mycroft has started that have not yet taken their first prompt, by
// title, with when they were started (see firstPrompt.ts).
const unprompted = new Map<string, { at: number }>();

// Sessions Mycroft is restarting right now, by row id. Stopping the old process
// fires its SessionEnd, which must not end the session: the conversation
// carries on under a new Claude Code id.
const waking = new Set<number>();
// When each of those restarts began.
const wakingSince = new Map<number, number>();

// What the operator said a session is, for sessions Mycroft has asked Claude
// Code to start but has not yet heard from, by title. The first hook from a
// session of that title takes it. A session's project and task come from here
// or from a person, never from where its process happens to be running.
const pendingStarts = new Map<
  string,
  {
    project_id: number | null;
    task: string | null;
    model: string;
    permissionMode: string | null;
    thread_id: number | null;
    purpose: AgentPurpose | null;
    startedBy: AgentStartedBy;
    parent_session_id: number | null;
    replaces_session_id?: number | null;
    /** The account it was started on; null when none is on record as signed in. */
    account_id?: number | null;
  }
>();

/** Every session Claude Code lists, under the default login and every account's login folder. */
async function listAgents() {
  return claudeCode.agents([...(await quotaService.accountFolders()).values()]);
}

// Sessions whose rules Mycroft put in their system prompt when starting them, by title.
const rulesByFlag = new Set<string>();

// OBSERVED, not measured to the character: on 2026-12-13 a SessionStart hook's
// additionalContext of about 20,000 characters reached the model cut off after
// roughly the first 10,000. Anything longer than this is not sent that way.
const HOOK_CONTEXT_LIMIT = 8_000;

/** Rules for a session Mycroft did not start: in full if they fit a hook's answer, else a pointer. */
function hookRules(rules: string): string {
  if (rules.length <= HOOK_CONTEXT_LIMIT) return rules;
  return 'Mycroft holds the rules and notes for this project, and they are too long to give here. Before any other work, call the mycroft list_parts tool, then read every part of kind "rule" and "notes" with get_part, and work under them.';
}

/**
 * Write a session's rules where Claude Code can be pointed at them, outside any
 * repo. Null when its project does not take its rules from Mycroft.
 */
async function rulesFileFor(project_id: number, cwd: string, title: string) {
  const rules = await instructionsService.forFolder(project_id, cwd);
  if (!rules) return null;
  const dir = join(mycroftHome(), 'rules');
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, `${title.replace(/[^A-Za-z0-9._-]/g, '_')}.md`);
  await writeFile(file, rules, { mode: 0o600 });
  rulesByFlag.add(title);
  return file;
}

// What Claude Code calls the mode in which it asks before anything not already allowed.
const ASK_MODE = 'default';

const NEVER = new Promise<void>(() => undefined);

/** Find the session a hook is about, registering it on its first event of any kind. */
async function sessionFor(externalId: string, event: string, body: BridgeHookBody, actor: Actor) {
  const known = await agentSessionService.findOne({ externalId });
  if (known || event === 'SessionEnd') return known;

  const agents = await listAgents();
  const agent = agents.find((a) => a.sessionId === externalId);
  const title = str(body['session_title']) ?? agent?.name ?? externalId.slice(0, 8);
  const launch =
    agent?.kind === 'background' || agent?.kind === 'interactive' ? agent.kind : 'unknown';

  // Claude Code gives a resumed session a new id. A live session of the same
  // name whose old id Claude Code no longer lists is the same conversation in
  // a new process, so the row follows it: its history and its waiting mail
  // stay in one place, and a screen open on it keeps working.
  //
  // A session Mycroft is restarting right now is known for certain: the new
  // process is the one it just asked for. That holds even while Claude Code
  // still lists the old process (it takes a moment to go), and for a session
  // that had ended and is being started again from its conversation. Before
  // this was checked first, both cases made a second record with no thread,
  // and the thread lost sight of its own session (seen 2026-12-20).
  let previous: Session | undefined;
  for (const id of waking) {
    const row = await agentSessionService.findById(id);
    if (row && row.title === title) {
      previous = row;
      break;
    }
  }
  previous ??= (await agentSessionService.findLive()).find(
    (s) => s.title === title && !agents.some((a) => a.sessionId === s.externalId),
  );
  if (previous) {
    waking.delete(previous.id);
    held.get(previous.id)?.({});
    const adopted = await agentSessionService.update(
      previous.id,
      {
        externalId,
        launch,
        cwd: str(body['cwd']) ?? previous.cwd,
        lastSeenAt: new Date(),
        // One that had ended is live again; what it is doing follows from its next events.
        ...(previous.state === 'ended' ? { state: 'idle' as const, asleep: false } : {}),
      },
      actor,
    );
    return adopted ?? previous;
  }

  // A session started from a terminal says nothing about its project, so it is
  // filed once under the project whose folder it started in. That is a first
  // guess a person can change; it is not looked at again.
  const cwd = str(body['cwd']) ?? '';
  const asked = pendingStarts.get(title);
  pendingStarts.delete(title);
  const guessed = asked ? undefined : await projectFolderService.findContaining(cwd);
  const registered = await agentSessionService.register(
    {
      externalId,
      title,
      cwd,
      kind: 'claude_code',
      launch,
      state: 'idle',
      project_id: asked ? asked.project_id : (guessed?.project_id ?? null),
      task: asked?.task ?? null,
      model: asked?.model ?? null,
      permissionMode: asked?.permissionMode ?? null,
      thread_id: asked?.thread_id ?? null,
      purpose: asked?.purpose ?? null,
      // One Mycroft did not ask for was started by hand, in a terminal.
      startedBy: asked?.startedBy ?? 'operator',
      parent_session_id: asked?.parent_session_id ?? null,
      replaces_session_id: asked?.replaces_session_id ?? null,
      account_id: asked?.account_id ?? null,
    },
    actor,
  );
  if (registered.replaces_session_id !== null) await takeOver(registered, actor);
  return registered;
}

/**
 * A fresh session started in place of one that had grown too long has been
 * heard from: the old one is ended, its process stopped if it still has one,
 * and whatever was waiting for it is moved to the new one, which takes it
 * with its first prompt. Until now the old one stayed as it was, so a message
 * sent to the thread in the meantime waited for it ('starting') rather than
 * starting a third session.
 */
async function takeOver(fresh: Session, actor: Actor): Promise<void> {
  const oldId = fresh.replaces_session_id;
  if (oldId === null) return;
  const old = await agentSessionService.findById(oldId);
  if (!old) return;
  // Still marked as restarting, so its process's SessionEnd is not taken for
  // the end of the work.
  waking.add(old.id);
  await claudeCode.stop(old.externalId, await quotaService.folderOf(old)).catch(() => false);
  for (const message of await busMessageService.findWaitingFor(old.id))
    await busMessageService.update(message.id, { toSession_id: fresh.id }, actor);
  // Its open questions are the fresh session's now, as its handover told it:
  // an answer goes to it, and "needs you" never points at the ended one
  // (thread 226, 2026-12-28: four questions stayed up for good this way).
  for (const q of await operatorQuestionService.findOpenForSessions([old.id]))
    await operatorQuestionService.update(q.id, { session_id: fresh.id }, actor);
  await agentSessionService.update(
    old.id,
    { state: 'ended', asleep: false, awaitingReply: false },
    actor,
  );
  waking.delete(old.id);
  wakingSince.delete(old.id);
  unprompted.delete(old.title);
  await sessionReplacementService.arrived(old.id, fresh.id, actor);
  await agentSessionService.announce(old.id);
  if (fresh.thread_id !== null) await threadService.announce(fresh.thread_id);
}

// Asked, when a session would be restarted, whether to start a fresh one in
// its place instead. The threads code answers, so this file need not know
// what a thread's handover holds. True: it did, and the old session waits for
// the new one to be heard from.
let replacer: ((session: Session, actor: Actor) => Promise<boolean>) | null = null;

const HOW: Record<BridgeSendResult['how'], string> = {
  held: 'it was waiting and has it now',
  working: 'it reaches it at its next tool call, or when its current turn ends',
  background:
    'its turn is over but it is waiting on a job it started; it gets it when that job ends',
  woken: 'it was idle and was restarted to receive it',
  starting: 'it is starting, and gets it as soon as that has finished',
  queued: 'it waits for its next prompt in a terminal',
  kept: 'it was not woken; it gets it with its next turn',
};

async function sendMessage(
  asked: Session,
  sender: Session | undefined,
  text: string,
  actor: Actor,
  // How it reaches the session (messaging/routes.ts): started for at once,
  // handed over at the end of the turn running now, or kept for the next turn.
  delivery: Delivery = 'wake',
  kind: BusMessageKind = 'message',
): Promise<BridgeSendResult> {
  // A turn running now takes it at its end; with none running it is kept.
  const wake = delivery === 'wake' || (delivery === 'turn_end' && asked.state === 'working');
  // A session Mycroft put to sleep is woken by having something sent to it.
  const revive = wake && asked.state === 'ended' && asked.asleep;
  const target = revive
    ? ((await agentSessionService.update(asked.id, { state: 'idle', asleep: false }, actor)) ??
      asked)
    : asked;
  const message = await busMessageService.create(
    {
      fromSession_id: sender?.id ?? null,
      toSession_id: target.id,
      kind,
      body: text,
      status: wake ? 'queued' : 'kept',
      deliveredAt: null,
    },
    actor,
  );
  // The sender now expects an answer — unless this IS the answer, to a session
  // that was waiting on one.
  if (sender && !target.awaitingReply)
    await agentSessionService.update(sender.id, { awaitingReply: true }, actor);

  const how = wake ? await deliver(target, actor, revive) : 'kept';
  await sessionEventService.create(
    {
      session_id: target.id,
      type: 'bus.message',
      payload: { message_id: message.id, from: sender?.title ?? 'mycroft', how },
    },
    actor,
  );
  await agentSessionService.announce(target.id);
  void noteOwn({
    kind: 'deliver_message',
    thread_id: target.thread_id,
    session_id: target.id,
    summary: `Carried a message from ${sender?.title ?? 'Mycroft or the operator'} to ${target.title}: ${HOW[how]}`,
    detail: { message_id: message.id, how },
  });
  return { to: target.title, how };
}

// When this server process started. What it holds in memory (parked turns,
// watches on finished sessions) is only for turns that ended since.
const BOOTED = Date.now();

const CUT_SHORT =
  'Its process went away part way through a turn, so the work stopped unfinished. Send it on again to pick it up from its conversation.';

/** A Claude Code session Mycroft started in the background on this machine. */
const ourBackground = (session: Session) =>
  session.kind === 'claude_code' && session.launch === 'background' && session.machine_id === null;

/**
 * Whether a session's record may be put right from Claude Code's listing: not
 * one whose state this process still has in hand (a restart under way, a first
 * prompt not yet taken, a turn parked here), not one heard from in the last
 * minute, whose record may be a moment behind, and not one held on a
 * permission prompt.
 */
function settled(session: Session, now: number): boolean {
  if (waking.has(session.id) || unprompted.has(session.title) || held.has(session.id)) return false;
  if (session.state === 'held' && session.needs === 'permission') return false;
  return !session.lastSeenAt || now - session.lastSeenAt.getTime() >= FIRST_PROMPT_WAIT_MS;
}

/**
 * How a turn the server did not hear the end of stands, from the session's
 * own record. Closing words found there are kept as the turn's reply, in the
 * same place a Stop hook's are, marked as read back, so the thread's history
 * shows them.
 */
async function missedEnd(
  session: Session,
  actor: Actor,
): Promise<{ ended: boolean; reply: string | null }> {
  const end = await readTurnEnd(session.cwd, session.externalId);
  if (!end?.ended) return { ended: false, reply: session.lastMessage };
  if (end.said && end.said !== session.lastMessage)
    await sessionEventService.create(
      {
        session_id: session.id,
        type: 'hook.Stop',
        payload: {
          session_id: session.externalId,
          last_assistant_message: end.said,
          recovered: "read from the session's own record: its Stop hook was not heard",
        },
      },
      actor,
    );
  return { ended: true, reply: end.said ?? session.lastMessage };
}

export const bridgeService = {
  /** A lifecycle hook from a session. Recorded first, then answered. */
  async hook(
    event: string,
    body: BridgeHookBody,
    /** Resolves when the caller hangs up before it is answered. */
    gone: Promise<void> = NEVER,
  ): Promise<BridgeHookResult> {
    const actor = await systemActor();
    const externalId = str(body['session_id']);
    // Not a hook: the status line's input, sent when the account's usage
    // figures change. It is read for those and not kept as an event.
    if (event === 'StatusLine') {
      await quotaService.fromStatusLine(externalId ?? null, body);
      return {};
    }
    const session = externalId ? await sessionFor(externalId, event, body, actor) : undefined;
    // A tool call is only recorded, and arrives for every tool a session uses.
    // What it was given is cut short, so a file being written is not kept whole.
    if (event === 'PreToolUse') {
      await sessionEventService.create(
        { session_id: session?.id ?? null, type: 'hook.PreToolUse', payload: toolCall(body) },
        actor,
      );
      // An open console shows the work as it happens.
      if (session) showWork(session.id);
      return {};
    }
    // A tool call has finished: mail waiting for the session goes in now, in
    // the middle of its turn, rather than at the turn's end. The operator's
    // ask, 2026-12-27: a line for a working session must reach it while it
    // works, as a line typed into Claude Code mid-turn does. Not kept as an
    // event (the call is recorded at PreToolUse), and never handed to one of
    // its helpers, whose calls carry an agent_id: the mail is the session's.
    if (event === 'PostToolUse') {
      if (!session || str(body['agent_id'])) return {};
      const mail = await take(session, actor);
      if (!mail) return {};
      await sessionEventService.create(
        {
          session_id: session.id,
          type: 'bus.midturn',
          payload: { after: str(body['tool_name']) ?? null },
        },
        actor,
      );
      await agentSessionService.announce(session.id);
      return {
        hookSpecificOutput: {
          hookEventName: 'PostToolUse',
          additionalContext: `${mail}\n${MID_TURN}`,
        },
      };
    }
    // The same tool call, sent a second time and waited on, for the tools that
    // can reach outside the session's folder: whether a risk rule covers it and
    // what the rule's check said. It is recorded as a risk check when a rule
    // holds it, not as an event: the call itself is already recorded above.
    if (event === 'ToolGate') {
      if (!session) return {};
      const gate = await riskService.gate(
        session,
        str(body['tool_name']) ?? '',
        body['tool_input'],
        gone,
      );
      if (gate.decision !== 'pass')
        return {
          hookSpecificOutput: {
            hookEventName: 'PreToolUse',
            permissionDecision: gate.decision,
            permissionDecisionReason: gate.reason,
          },
        };
      // A command that reads the session's own files through a login folder's
      // link is given the real path, or Claude Code stops to ask about it
      // (linkedProjects.ts). Nothing is decided for it: only the path changes.
      const input = body['tool_input'];
      const command =
        input && typeof input === 'object'
          ? str((input as Record<string, unknown>)['command'])
          : null;
      if (str(body['tool_name']) !== 'Bash' || !command) return {};
      const real = unlinked(
        command,
        (await accountService.findAll()).flatMap((a) => (a.configDir ? [a.configDir] : [])),
        projectsHome(),
      );
      return real === command
        ? {}
        : {
            hookSpecificOutput: {
              hookEventName: 'PreToolUse',
              updatedInput: { ...(input as Record<string, unknown>), command: real },
            },
          };
    }
    await sessionEventService.create(
      { session_id: session?.id ?? null, type: `hook.${event}`, payload: body },
      actor,
    );
    // Stopped by its account's usage limit: the account is marked full, so the
    // router sends work elsewhere, and the session says why it stopped.
    if (event === 'StopFailure' && isRateLimit(body)) {
      const account = await quotaService.limitHit(externalId ?? null);
      if (session)
        await agentSessionService.update(
          session.id,
          {
            needs: 'failure',
            needsNote: `Stopped by the usage limit of ${account ?? 'its account'}. Send it on again once the limit has passed, or move the work to another model.`,
          },
          actor,
        );
      return {};
    }
    if (!session) return {};
    // What the session says it is running on, kept as it changes.
    const effortNow = str((body['effort'] as Record<string, unknown> | undefined)?.['level']);
    const modelNow = str(body['model']);
    const seen = {
      lastSeenAt: new Date(),
      ...(modelNow && modelNow !== session.modelSeen ? { modelSeen: modelNow } : {}),
      ...(effortNow && effortNow !== session.effort ? { effort: effortNow } : {}),
    };

    if (event === 'SessionStart') watchForTools(session.id, session.externalId, actor);
    // A restarted session is about to be handed a prompt that needs the bus.
    if (event === 'SessionStart' && RESTARTED.has(str(body['source']) ?? ''))
      await toolsConnected(session.externalId);

    // A helper the session started inside itself is a thread of its own.
    if (event === 'SubagentStart')
      void helpersService
        .started(session, str(body['agent_id']) ?? null, str(body['agent_type']) ?? null)
        .catch(() => undefined);
    if (event === 'SubagentStop')
      void helpersService.stopped(session, str(body['agent_id']) ?? null).catch(() => undefined);

    if (event === 'SessionEnd') {
      // Its helpers end with its process, restarted or not.
      void helpersService.sessionEnded(session.id).catch(() => undefined);
      // Mycroft stopped this process to restart it: the session is not over.
      if (waking.has(session.id)) return {};
      // Ended without ever taking a prompt: nothing is waiting on that any more.
      unprompted.delete(session.title);
      connected.delete(session.externalId);
      // A session that ends by itself is not asleep; one Mycroft is putting to
      // sleep is marked so after this, by the code that stopped it.
      await agentSessionService.update(
        session.id,
        { ...seen, state: 'ended', asleep: false },
        actor,
      );
      held.get(session.id)?.({});
      // A worker of the core's: the core decides what its ending means.
      if (await forWorkItem(session)) {
        if (workGone) void workGone(session).catch(() => undefined);
        return {};
      }
      // A fresh session on its way takes its questions over when heard from.
      if (!(await sessionReplacementService.findPendingFrom(session.id).catch(() => null)))
        for (const told of goneHandlers) void told(session, actor).catch(() => undefined);
      return {};
    }

    if (event === 'UserPromptSubmit') {
      // It has taken a prompt: from here it can be restarted to deliver mail.
      unprompted.delete(session.title);
      await agentSessionService.update(
        session.id,
        { ...seen, state: 'working', needs: 'nothing', needsNote: null },
        actor,
      );
      const mail = await take(session, actor, true);
      return mail
        ? { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: mail } }
        : {};
    }

    if (event === 'Stop') {
      const lastMessage = str(body['last_assistant_message']) ?? session.lastMessage;
      const mail = await take(session, actor);
      if (mail) {
        await agentSessionService.update(
          session.id,
          { ...seen, lastMessage, state: 'working' },
          actor,
        );
        return { decision: 'block', reason: mail };
      }
      // A worker of the core's has one turn: its end is the end of its piece.
      // No handover is written and no watch is set to put it to sleep; the
      // core ends it, or keeps the turn going when nothing was handed back.
      if (await forWorkItem(session)) {
        const more = workTurnEnded
          ? await workTurnEnded(session, lastMessage).catch(() => null)
          : null;
        await agentSessionService.update(
          session.id,
          { ...seen, lastMessage, state: more ? 'working' : 'idle' },
          actor,
        );
        if (more) return { decision: 'block', reason: more };
        void countTokens(session.id, session.cwd, session.externalId, actor);
        return {};
      }
      if (!session.awaitingReply) {
        await agentSessionService.update(
          session.id,
          { ...seen, lastMessage, state: 'idle' },
          actor,
        );
        void countTokens(session.id, session.cwd, session.externalId, actor);
        await handoverService.turnEnded(session.id, { reply: lastMessage, failed: false }, actor);
        watchIdle(session.id, actor);
        return {};
      }
      // It asked someone something: keep the turn open so the answer lands
      // without a restart.
      await agentSessionService.update(session.id, { ...seen, lastMessage, state: 'held' }, actor);
      const result = await new Promise<BridgeHookResult>((resolve) => {
        const timer = setTimeout(() => resolve({}), HOLD_MS);
        held.set(session.id, (value) => {
          clearTimeout(timer);
          resolve(value);
        });
      });
      held.delete(session.id);
      const stillLive = (await agentSessionService.findById(session.id))?.state !== 'ended';
      if (stillLive) {
        await agentSessionService.update(
          session.id,
          { state: 'decision' in result ? 'working' : 'idle' },
          actor,
        );
        if (!('decision' in result))
          await handoverService.turnEnded(session.id, { reply: lastMessage, failed: false }, actor);
      }
      return result;
    }

    // Claude Code is about to ask permission for something. A background
    // session has nobody at its prompt, so the request is held open and brought
    // to the console; the answer goes back as the hook's own decision. A
    // session in someone's terminal is answered there: whether Claude Code
    // shows its own prompt while a hook is still deciding is not documented,
    // and holding it could leave the person at the keyboard waiting on the
    // console, so for those this only marks the session as blocked.
    if (event === 'PermissionRequest') {
      const tool = str(body['tool_name']) ?? 'a tool';
      const asking = summarise(tool, body['tool_input']);
      await agentSessionService.update(
        session.id,
        { ...seen, needs: 'permission', needsNote: asking },
        actor,
      );
      if (session.launch !== 'background') return {};
      // What it is trying to do, in plain English, ahead of the command
      // (the operator, 2026-12-27).
      const thread =
        session.thread_id === null ? null : await threadService.findById(session.thread_id);
      const plain = await describeAction({
        tool,
        action: asking,
        thread: thread?.title ?? null,
        ask: null,
      }).catch(() => null);
      // The command in a code block, so markdown does not redraw it (risk.service).
      const note = `${plain ? `${plain}\n` : ''}${codeBlock(asking)}`;
      await agentSessionService.update(session.id, { needsNote: note }, actor);
      await alerts.send({
        kind: 'permission',
        title: `${session.title} is blocked until you allow something`,
        body: note,
      });
      const approval = await approvalService.open(
        { session_id: session.id, tool, input: body['tool_input'] },
        actor,
      );
      const wait = approvalService.wait(approval.id, gone);
      await agentSessionService.announce(session.id);
      const outcome = await wait;
      if (typeof outcome === 'object')
        return {
          hookSpecificOutput: {
            hookEventName: 'PermissionRequest',
            decision:
              outcome.decision === 'allow'
                ? { behavior: 'allow' }
                : {
                    behavior: 'deny',
                    message: outcome.message ?? 'Denied from the Mycroft console.',
                  },
          },
        };
      await approvalService.withdraw(approval.id, actor);
      // Dropped from the session's end: it was answered at its own prompt, or
      // the session stopped. Nobody answered in time: it is refused, and the
      // session told so, so that it carries on or hands back what it needs.
      // Handed back to Claude Code's own prompt instead, a background session
      // waited there for good: nothing but `claude attach` reaches that prompt
      // (the workers of threads 533 and 595, 2026-12-31).
      await agentSessionService.update(session.id, { needs: 'nothing', needsNote: null }, actor);
      if (outcome === 'gone') return {};
      return {
        hookSpecificOutput: {
          hookEventName: 'PermissionRequest',
          decision: { behavior: 'deny', message: UNANSWERED },
        },
      };
    }

    // Claude Code is showing its own permission prompt. What is being asked
    // for, when the PermissionRequest hook already recorded it, is kept.
    if (event === 'Notification' && str(body['notification_type']) === 'permission_prompt') {
      await agentSessionService.update(
        session.id,
        {
          ...seen,
          needs: 'permission',
          ...(session.needs === 'permission' ? {} : { needsNote: str(body['message']) ?? null }),
        },
        actor,
      );
      return {};
    }

    await agentSessionService.update(session.id, seen, actor);
    if (event === 'SessionStart') {
      // A project whose rules Mycroft holds has them given here, at start.
      // Recorded here whichever way they reach the session. One Mycroft started
      // already has them in its system prompt (see rulesFileFor); only a
      // session started elsewhere is given them through this hook.
      const rules = await instructionsService.atStart(session);
      const context = rules && !rulesByFlag.has(session.title) ? hookRules(rules) : '';
      return {
        hookSpecificOutput: {
          hookEventName: 'SessionStart',
          additionalContext: context ? `${NOTE_HINT}\n\n${context}` : NOTE_HINT,
        },
      };
    }
    return {};
  },

  /** A session's own line on where its work stands. False when nothing live answers to it. */
  async note(input: BridgeNote): Promise<boolean> {
    const session = await agentSessionService.resolveLive(input.from);
    if (!session) return false;
    const actor = await systemActor();
    await agentSessionService.update(session.id, { note: input.text }, actor);
    // A line in its thread's history, and the one that thread serves, by the
    // "progress" routing rule: read by the operator, no agent woken for it.
    await busMessageService.create(
      {
        fromSession_id: session.id,
        toSession_id: null,
        kind: 'progress',
        body: input.text,
        status: 'delivered',
        deliveredAt: new Date(),
      },
      actor,
    );
    if (session.thread_id !== null) {
      await threadService.announce(session.thread_id);
      const thread = await threadService.findById(session.thread_id);
      if (thread?.parent_id) await threadService.announce(thread.parent_id);
    }
    return true;
  },

  /** Send a message to a session. Returns null when nothing live answers to `to`. */
  async send(input: BridgeSend): Promise<BridgeSendResult | null> {
    const actor = await systemActor();
    const target = await agentSessionService.resolveLive(input.to);
    if (!target) return null;
    const sender = input.from ? await agentSessionService.resolveLive(input.from) : undefined;
    return sendMessage(target, sender, input.text, actor);
  },

  /** A person at the control surface messaging a session; the message is theirs, not the System user's. */
  async sendFromOperator(
    sessionId: number,
    text: string,
    actor: Actor,
  ): Promise<BridgeSendResult | null> {
    const target = await agentSessionService.findById(sessionId);
    if (!target || (target.state === 'ended' && !target.asleep)) return null;
    // The operator has answered: whatever it wanted from them, it has had.
    if (target.needs !== 'nothing')
      await agentSessionService.update(target.id, { needs: 'nothing', needsNote: null }, actor);
    return sendMessage(target, undefined, text, actor);
  },

  /**
   * Mycroft itself telling a session something. Unlike the operator's word, it
   * answers nothing the session was waiting on. How it is delivered comes from
   * the routing rules (messaging/routes.ts); by default it wakes the session.
   */
  async sendFromMycroft(
    sessionId: number,
    text: string,
    actor: Actor,
    { delivery = 'wake', kind = 'message' }: { delivery?: Delivery; kind?: BusMessageKind } = {},
  ): Promise<BridgeSendResult | null> {
    const target = await agentSessionService.findById(sessionId);
    if (!target || (target.state === 'ended' && !target.asleep)) return null;
    return sendMessage(target, undefined, text, actor, delivery, kind);
  },

  /**
   * Start a new Claude Code session in a project's folder. The session
   * registers itself over its own hooks a moment later; this only launches it.
   * Returns null for an unknown project, or `error` with Claude Code's own
   * words when it refused.
   */
  async start(
    // A thread may have no project: it then names its own folder and title.
    input: Omit<SessionStart, 'project_id'> & { project_id: number | null },
    actor: Actor,
    // Where to run it instead of the project's folder: a thread's own folder.
    workdir?: string,
    // What the router reads to choose a model, when that is not the whole of
    // what the session is told: a thread's ask, without the brief around it.
    ask?: string,
    // What started it, when that was not the operator filling in the start
    // form: Mycroft for a thread, or another session's ask.
    by: {
      startedBy: AgentStartedBy;
      parent_session_id: number | null;
      replaces_session_id?: number | null;
      /** The one runtime the router may choose a model of, when it chooses. */
      runtime?: string;
    } = {
      startedBy: 'operator',
      parent_session_id: null,
    },
  ): Promise<SessionStartResult | { error: string } | null> {
    const project =
      input.project_id === null ? null : await projectService.findById(input.project_id);
    if (input.project_id !== null && !project) return null;
    if (!project && !workdir) return { error: 'A session with no project needs a folder.' };
    const projectId = project?.id ?? null;

    // Which model: the router's choice, Claude Code's own, or a named one.
    let model: string | undefined;
    let reason: string | null = null;
    let route_id: number | null = null;
    if (input.model === SESSION_MODEL_AUTO) {
      // The router's own model call is counted against the thread it is for.
      const route = await forThread(input.thread_id ?? null, () =>
        routingService.suggest(
          {
            body: ask ?? input.body,
            ...(project ? { project_id: project.id } : {}),
            purpose: input.purpose ?? null,
          },
          actor,
          by.runtime ? { runtime: by.runtime } : undefined,
        ),
      );
      if (route && !('error' in route)) ({ model, reason, id: route_id } = route);
      // A thread's work is not held up by the router: it starts on Claude
      // Code's own model, and the failure is on record as a route decision.
      else if (input.thread_id == null)
        return { error: `Mycroft could not choose a model: ${route?.error ?? 'no project'}` };
    } else if (input.model !== SESSION_MODEL_DEFAULT) {
      model = input.model;
    }
    const option = model === undefined ? undefined : await modelOptionService.findByName(model);
    if (model !== undefined && !option?.enabled)
      return { error: `There is no enabled model called "${model}" in the catalogue.` };

    // Where it works: the folder asked for, else the project's first folder,
    // else a folder of Mycroft's own for a project that has none.
    const folders = project ? await projectFolderService.findForProject(project.id) : [];
    const folder =
      input.folder_id === undefined ? folders[0] : folders.find((f) => f.id === input.folder_id);
    if (input.folder_id !== undefined && !folder)
      return { error: 'That folder does not belong to the project.' };
    const cwd =
      workdir ?? folder?.path ?? join(mycroftHome(), 'workspaces', `project-${projectId}`);
    if (!folder && !workdir) await mkdir(cwd, { recursive: true });

    const title = input.title ?? `${project?.name ?? 'session'}-${randomBytes(2).toString('hex')}`;
    const ran = option?.name ?? SESSION_MODEL_DEFAULT;
    const task = input.task ?? null;

    let started: { ok: boolean; out: string };
    if (option?.runtime === 'openai_compatible') {
      if (!option.endpoint)
        return { error: `The model "${option.name}" has no endpoint set in the catalogue.` };
      const session = await agentSessionService.register(
        {
          externalId: randomUUID(),
          title,
          cwd,
          kind: 'native',
          launch: 'background',
          state: 'working',
          project_id: projectId,
          task,
          model: ran,
          thread_id: input.thread_id ?? null,
          purpose: input.purpose ?? null,
          ...by,
        },
        actor,
      );
      void runNative(session, input.body);
      started = { ok: true, out: `native session ${session.id}` };
    } else {
      const permissionMode = input.permissions === 'ask' ? ASK_MODE : null;
      // The account it runs on is chosen now and kept for its whole life.
      const account = (await quotaService.pickAccount().catch(() => null))?.account ?? null;
      pendingStarts.set(title, {
        account_id: account?.id ?? null,
        project_id: projectId,
        task,
        model: ran,
        permissionMode,
        thread_id: input.thread_id ?? null,
        purpose: input.purpose ?? null,
        ...by,
      });
      const rulesFile = project ? await rulesFileFor(project.id, cwd, title) : null;
      // Marked before the start is asked for: Claude Code can have the session
      // running, and its prompt taken, before the start call comes back, and a
      // mark set after that would never be cleared.
      unprompted.set(title, { at: Date.now() });
      started = await claudeCode.start({
        configDir: account?.configDir ?? null,
        cwd,
        title,
        prompt: input.body,
        ...(rulesFile ? { rulesFile } : {}),
        ...(permissionMode ? { permissionMode } : {}),
        ...(option ? { model: option.modelRef } : {}),
      });
      if (!started.ok) {
        unprompted.delete(title);
        pendingStarts.delete(title);
      }
      void noteOwn({
        kind: 'start_session',
        thread_id: input.thread_id ?? null,
        summary: started.ok
          ? `Started the session ${title} in ${cwd}${account ? ` on ${account.name}` : ''}`
          : `Could not start the session ${title}: ${started.out.slice(0, 300)}`,
        failed: !started.ok,
        detail: {
          model: option?.modelRef ?? null,
          permissionMode: permissionMode ?? null,
          account_id: account?.id ?? null,
        },
      });
    }
    await sessionEventService.create(
      {
        session_id: null,
        type: 'console.start',
        payload: { project_id: projectId, title, model: ran, route_id, ...started },
      },
      actor,
    );
    return started.ok ? { title, model: ran, reason } : { error: started.out };
  },

  /**
   * What happened in a session, oldest first: prompts, the session's replies,
   * bus messages in and out, and process starts and stops.
   */
  async timeline(sessionId: number, limit: number): Promise<SessionTimeline | null> {
    const session = await agentSessionService.findById(sessionId);
    if (!session) return null;
    const [eventRows, messages] = await Promise.all([
      sessionEventService.findLatestForSession(sessionId, limit),
      busMessageService.findLatestForSession(sessionId, limit),
    ]);

    const titles = new Map<number, string>();
    const titleOf = async (id: number | null) => {
      if (id === null) return 'mycroft';
      if (!titles.has(id))
        titles.set(id, (await agentSessionService.findById(id))?.title ?? `#${id}`);
      return titles.get(id) ?? 'mycroft';
    };

    const items: SessionTimeline['items'] = [];
    for (const event of eventRows) {
      const payload = (event.payload ?? {}) as Record<string, unknown>;
      const item = (kind: SessionTimeline['items'][number]['kind'], text: string) =>
        items.push({ key: `e${event.id}`, at: event.createdAt, kind, text, peer: null });
      const prompt = str(payload['prompt']);
      const reply = str(payload['last_assistant_message']);
      // Everything that starts a turn arrives as a prompt; only what a person
      // typed is shown as one. Bus mail is already in the list as the message.
      const from = prompt ? promptKind(prompt) : null;
      if (event.type === 'hook.UserPromptSubmit' && prompt && from === 'helper')
        item('lifecycle', 'A sub-agent handed its result back to the session');
      else if (event.type === 'hook.UserPromptSubmit' && prompt && from === 'harness')
        item('lifecycle', harnessNotice(prompt));
      else if (event.type === 'hook.UserPromptSubmit' && prompt && from === 'typed')
        item('prompt', prompt);
      else if (event.type === 'hook.Stop' && reply) item('reply', reply);
      else if (event.type === 'harness.prompt' && prompt && from === 'typed')
        item('prompt', prompt);
      else if (event.type === 'harness.reply' && reply) item('reply', reply);
      else if (event.type === 'harness.tool')
        item(
          'lifecycle',
          `Used ${str(payload['name']) ?? 'a tool'} ${str(payload['arguments']) ?? ''}`,
        );
      else if (event.type === 'harness.error')
        item('lifecycle', str(payload['error']) ?? 'The turn failed');
      else if (event.type === 'hook.SessionStart')
        item('lifecycle', `Process started (${str(payload['source']) ?? 'unknown'})`);
      else if (event.type === 'hook.SessionEnd')
        item('lifecycle', `Process ended (${str(payload['reason']) ?? 'unknown'})`);
      else if (event.type === 'bus.wake')
        item(
          'lifecycle',
          payload['ok'] === true
            ? 'Restarted by Mycroft to deliver a message'
            : `Could not restart: ${str(payload['out']) ?? 'unknown'}`,
        );
    }
    for (const message of messages) {
      const base = { key: `m${message.id}`, at: message.createdAt, text: message.body };
      if (message.toSession_id === sessionId)
        items.push({ ...base, kind: 'received', peer: await titleOf(message.fromSession_id) });
      else if (message.toSession_id === null) {
        // Questions and progress lines are drawn as themselves, by the thread's
        // history (routing rules); only a report is a report.
        if (message.kind === 'question' || message.kind === 'progress') continue;
        items.push({ ...base, kind: 'report', peer: 'mycroft' });
      } else items.push({ ...base, kind: 'sent', peer: await titleOf(message.toSession_id) });
    }
    items.sort((a, b) => a.at.getTime() - b.at.getTime() || a.key.localeCompare(b.key));
    const parked = (await parkedItemService.findOpen()).filter((p) => p.session_id === sessionId);
    return { session, items, parked };
  },

  /** Something a session is telling Mycroft itself: a message, or the result of a task. */
  async report(
    input: BridgeReport,
    // `packet`: the bus line a result packet is also said as (packets.service.ts).
    // The packet itself is what is acted on, so nobody is told of the line.
    origin: 'session' | 'packet' = 'session',
  ): Promise<{ id: number }> {
    const actor = await systemActor();
    const sender = await agentSessionService.resolveLive(input.from);
    // A message of the session's own to Mycroft is acted on, not only kept:
    // it waits until that is done, and anything else is read as it is stored.
    const acted = sender !== undefined && input.kind === 'message' && origin === 'session';
    const message = await busMessageService.create(
      {
        fromSession_id: sender?.id ?? null,
        toSession_id: null,
        kind: input.kind,
        body: input.text,
        status: acted ? 'queued' : 'delivered',
        deliveredAt: acted ? null : new Date(),
      },
      actor,
    );
    await sessionEventService.create(
      {
        session_id: sender?.id ?? null,
        type: `bus.${input.kind}`,
        payload: { message_id: message.id, from: input.from },
      },
      actor,
    );
    if (sender) await agentSessionService.announce(sender.id);
    // Not waited for: the session's call is answered at once.
    if (sender && acted) void toldMycroft.tell(sender, { id: message.id, text: input.text });
    return { id: message.id };
  },

  /** Be told when a session sends Mycroft itself a message. */
  onToldMycroft(told: ToldListener<Session>): void {
    toldMycroft.on(told);
  },

  /**
   * Hand over the messages sessions sent to Mycroft that a restart left
   * unread: stored, with nobody having finished acting on them. Resolves once
   * each is dealt with, with how many there were. One being acted on now is
   * left to that.
   */
  retellMycroft(): Promise<number> {
    return toldMycroft.unread();
  },

  /**
   * A thread was closed: put its finished sessions to sleep now. One still
   * working is put to sleep when its turn ends, by the usual watch.
   */
  async restThread(threadId: number): Promise<void> {
    const actor = await systemActor();
    for (const session of await agentSessionService.findForThreads([threadId]))
      await sleepIfDone(session.id, actor, 0).catch(() => undefined);
  },

  /** Ask to be told when Mycroft puts a finished session to sleep. */
  /** Be asked, when a session would be restarted, whether to replace it instead. */
  onReplace(decide: (session: Session, actor: Actor) => Promise<boolean>): void {
    replacer = decide;
  },

  onSleep(told: (session: Session) => Promise<void>): void {
    sleepHandlers.push(told);
  },

  /**
   * Be told when the turn of a worker of the core's ends (see forWorkItem).
   * What is returned is given to the worker and keeps its turn going; null
   * lets the turn end.
   */
  onWorkTurnEnded(told: (session: Session, said: string | null) => Promise<string | null>): void {
    workTurnEnded = told;
  },

  /** Be told when the process of a worker of the core's ends. */
  onWorkGone(told: (session: Session) => Promise<void>): void {
    workGone = told;
  },

  /** Be told when a session ends by itself with no fresh session taking over from it. */
  onGone(told: (session: Session, actor: Actor) => Promise<void>): void {
    goneHandlers.push(told);
  },

  /** A session's bus tools are connected: let its start-up carry on. */
  hello(externalId: string): void {
    connected.add(externalId);
    awaitingTools.get(externalId)?.();
    // Tools that connect late take back the warning that they had not.
    void (async () => {
      const session = await agentSessionService.findOne({ externalId });
      if (session?.needsNote !== TOOLS_MISSING) return;
      await agentSessionService.update(
        session.id,
        { needs: 'nothing', needsNote: null },
        await systemActor(),
      );
      await agentSessionService.announce(session.id);
    })().catch(() => undefined);
  },

  /**
   * Put right the records of sessions marked as working that Claude Code says
   * are not: one it reports blocked is held, waiting on something only its own
   * window can answer; one it reports idle is idle. One with no process is left
   * to settleGone, which knows a restart in hand from a process that has gone.
   */
  async settleWorking(actor: Actor): Promise<void> {
    const agents = await listAgents();
    for (const session of await agentSessionService.findLive()) {
      if (session.state !== 'working' || session.kind !== 'claude_code') continue;
      if (session.machine_id !== null) continue;
      const at = listed(agents.find((a) => a.sessionId === session.externalId));
      if (at === 'waiting')
        await agentSessionService.update(
          session.id,
          {
            state: 'held',
            needs: 'permission',
            needsNote:
              'Claude Code reports this session is blocked: it is waiting on something only its own window can answer.',
          },
          actor,
        );
      else if (at === 'idle')
        await agentSessionService.update(session.id, { state: 'idle' }, actor);
    }
  },

  /**
   * Put right the records of sessions whose process has gone without the
   * server hearing: one Mycroft started that Claude Code no longer lists, or
   * lists with no process. Its ending was missed (the server was restarting,
   * most often) or it idled out. It is marked asleep, which is what it is: its
   * conversation is kept, and it is started again from it the next time
   * something is sent to it. Returns how many were put right.
   *
   * One recorded as working had a turn open. Its own record says whether that
   * turn ran to its end. If it did, its closing words are taken from there and
   * the turn is ended as its Stop hook would have ended it. If it did not, the
   * turn was cut short, and the session says so as something that needs the
   * operator: work that stopped part way must not look finished or still going.
   *
   * A finished session that nothing holds is one Mycroft would have put to
   * sleep itself, so whatever is told of a sleep is told of this: a thread a
   * session proposed is closed and its result sent to the thread waiting on it.
   *
   * Left alone: a session being restarted or just started (its new process is
   * not listed under the old id yet), one heard from in the last minute, one
   * parked by this process at the end of its turn, one held on a permission
   * prompt, one on another machine, and every session when Claude Code lists
   * none at all, since that is also what a failed listing looks like.
   */
  async settleGone(actor: Actor, now = Date.now()): Promise<number> {
    // Judged per login folder: a folder that lists nothing may have failed to
    // list, so the sessions of that account are left alone.
    const folders = await quotaService.accountFolders();
    const agents = await claudeCode.agents([...folders.values()]);
    const answered = new Set(agents.map((a) => a.configDir ?? null));
    if (answered.size === 0) return 0;
    let gone = 0;
    for (const session of await agentSessionService.findLive()) {
      if (!ourBackground(session) || !settled(session, now)) continue;
      // A worker of the core's is never marked asleep: the core's own check
      // finds it gone and starts its piece again (core/stalled.job.ts).
      if (await forWorkItem(session)) continue;
      const folder = session.account_id === null ? null : (folders.get(session.account_id) ?? null);
      if (!answered.has(folder)) continue;
      if (listed(agents.find((a) => a.sessionId === session.externalId)) !== 'gone') continue;
      const turnOpen = session.state === 'working';
      const end = turnOpen ? await missedEnd(session, actor) : null;
      const cutShort = end !== null && !end.ended;
      await agentSessionService.update(
        session.id,
        {
          state: 'ended',
          asleep: true,
          ...(end?.ended ? { lastMessage: end.reply } : {}),
          ...(cutShort ? { needs: 'failure' as const, needsNote: CUT_SHORT } : {}),
        },
        actor,
      );
      connected.delete(session.externalId);
      if (turnOpen) void countTokens(session.id, session.cwd, session.externalId, actor);
      if (end?.ended || session.state === 'held')
        await handoverService.turnEnded(
          session.id,
          { reply: end?.reply ?? session.lastMessage, failed: false },
          actor,
        );
      void noteOwn({
        kind: 'close_session',
        thread_id: session.thread_id,
        session_id: session.id,
        summary: `Marked the session ${session.title} as asleep: Claude Code no longer has a process for it${
          cutShort
            ? ', and it was part way through a turn, which was cut short'
            : end?.ended
              ? '. Its last turn had run to its end without the server hearing; how it ended was read from its own record'
              : ''
        }. It starts again from its conversation when something is sent to it.`,
      });
      if (!cutShort) {
        const after = await agentSessionService.findById(session.id);
        if (after && (await nothingHolds(after)))
          for (const told of sleepHandlers) await told(after).catch(() => undefined);
      }
      await agentSessionService.announce(session.id);
      gone += 1;
    }
    return gone;
  },

  /**
   * End the turns whose ending the server did not hear, for sessions whose
   * process is still there: recorded as working, or parked at the end of a
   * turn by a server process that has since gone, while Claude Code says they
   * are idle. A Stop hook sent while the server was down is the usual cause.
   * The turn is ended as the hook would have ended it, with the closing words
   * read from the session's own record. Until this existed such a session read
   * as working for good: its mail waited on a turn that was over, its thread
   * never finished, and a thread waiting on it was never told. Returns how many
   * were put right.
   */
  async settleStopped(actor: Actor, now = Date.now()): Promise<number> {
    const agents = await listAgents();
    let stopped = 0;
    for (const session of await agentSessionService.findLive()) {
      if (!ourBackground(session) || !settled(session, now)) continue;
      if (session.state !== 'working' && session.state !== 'held') continue;
      if (await forWorkItem(session)) continue;
      if (listed(agents.find((a) => a.sessionId === session.externalId)) !== 'idle') continue;
      // A parked turn's ending was heard, and its words kept, when it was parked.
      const reply =
        session.state === 'held' ? session.lastMessage : (await missedEnd(session, actor)).reply;
      await agentSessionService.update(session.id, { state: 'idle', lastMessage: reply }, actor);
      void countTokens(session.id, session.cwd, session.externalId, actor);
      await handoverService.turnEnded(session.id, { reply, failed: false }, actor);
      watchIdle(session.id, actor);
      await agentSessionService.announce(session.id);
      void noteOwn({
        kind: 'close_session',
        thread_id: session.thread_id,
        session_id: session.id,
        summary: `Ended the turn of the session ${session.title}: Claude Code says it is idle, and the server had not heard its turn end. How it ended was read from its own record.`,
      });
      stopped += 1;
    }
    return stopped;
  },

  /**
   * Put to sleep the finished sessions this server process never set a watch
   * on: ones that finished before it started. The watch is a timer in the
   * process that heard the turn end, so a restart loses it, and without this a
   * thread whose session finished just before a restart would never be closed.
   */
  async restIdle(actor: Actor): Promise<void> {
    for (const session of await agentSessionService.findLive()) {
      if (session.state !== 'idle' || (session.stateSince?.getTime() ?? 0) >= BOOTED) continue;
      if (await forWorkItem(session)) continue;
      await sleepIfDone(session.id, actor, IDLE_CLOSE_AFTER_MS).catch(() => undefined);
    }
  },

  /**
   * Stop what a session is doing, its turn or a job it is waiting on, and
   * start it again on what is waiting for it, said first. With nothing
   * waiting it is only stopped, and put to sleep so the next message starts
   * it again from its own conversation. Only a background session Mycroft
   * started can be stopped from here.
   */
  async interrupt(
    sessionId: number,
    actor: Actor,
    // The operator's words to start it again on. Kept, not queued, so no tool
    // call hands them over to the turn about to be stopped.
    text: string | null = null,
  ): Promise<'restarted' | 'stopped' | 'not_ours' | 'gone' | 'failed'> {
    const target = await agentSessionService.findById(sessionId);
    if (!target || (target.state === 'ended' && !target.asleep)) return 'gone';
    if (!ourBackground(target)) return 'not_ours';
    if (text)
      await busMessageService.create(
        {
          fromSession_id: null,
          toSession_id: target.id,
          kind: 'message',
          body: text,
          status: 'kept',
          deliveredAt: null,
        },
        actor,
      );
    // Marked as restarting first, so its process's SessionEnd is not taken
    // for the end of the work. The start time is left unset so deliver()
    // below does not take this mark for a restart already under way.
    waking.add(target.id);
    wakingSince.delete(target.id);
    held.get(target.id)?.({});
    const folder = await quotaService.folderOf(target);
    if (target.state !== 'ended') {
      await claudeCode.stop(target.externalId, folder).catch(() => false);
      // Until Claude Code no longer lists it at work, a restart would be
      // refused as a turn in progress. PLACEHOLDER: ten tries a second apart,
      // not measured; a stop has so far been seen to take about a second.
      for (let i = 0; i < 10; i += 1) {
        const agent = (await claudeCode.agents(folder ? [folder] : [])).find(
          (a) => a.sessionId === target.externalId,
        );
        if (agent?.status !== 'busy') break;
        await new Promise((r) => setTimeout(r, 1_000));
      }
    }
    await sessionEventService.create(
      { session_id: target.id, type: 'bus.interrupt', payload: {} },
      actor,
    );
    const waiting = await busMessageService.findWaitingFor(target.id);
    if (waiting.length === 0) {
      await agentSessionService.update(target.id, { state: 'ended', asleep: true }, actor);
      waking.delete(target.id);
      await agentSessionService.announce(target.id);
      return 'stopped';
    }
    const now =
      (await agentSessionService.update(target.id, { state: 'idle', asleep: false }, actor)) ??
      target;
    const how = await deliver(now, actor, true, INTERRUPTED).catch(() => 'queued' as const);
    await agentSessionService.announce(target.id);
    return how === 'woken' || how === 'starting' ? 'restarted' : 'failed';
  },

  /**
   * Hand on mail that was left waiting: a message for a session that was
   * starting, or that could not be delivered when it was sent. Each idle
   * session with queued mail is tried again, so nothing waits for ever on a
   * moment that has passed. Returns how many sessions were given their mail.
   */
  async deliverWaiting(): Promise<number> {
    const actor = await systemActor();
    let given = 0;
    for (const session of await agentSessionService.findLive()) {
      if (session.state === 'working') continue;
      if ((await busMessageService.findQueuedFor(session.id)).length === 0) continue;
      const how = await deliver(session, actor).catch(() => 'queued' as const);
      if (how === 'woken' || how === 'held') given += 1;
    }
    return given;
  },

  async sessions(): Promise<BridgeSession[]> {
    const live = await agentSessionService.findLive();
    return live.map((s) => ({
      id: s.externalId,
      title: s.title,
      cwd: s.cwd,
      state: s.state,
      launch: s.launch,
    }));
  },
};

async function deliver(
  target: Session,
  actor: Actor,
  revive = false,
  // What the restarted session is told about why, after its mail.
  note = AFTER_RESTART,
): Promise<BridgeSendResult['how']> {
  const release = held.get(target.id);
  if (release) {
    const mail = await take(target, actor, true);
    if (mail) release({ decision: 'block', reason: mail });
    return 'held';
  }
  // A native session is run by this process: start its next turn here, or
  // leave the mail for the running turn to pick up when it ends.
  if (target.kind === 'native') {
    if (harnessService.isRunning(target.id)) return 'working';
    const mail = await take(target, actor, true);
    if (!mail) return 'queued';
    void runNative(target, mail);
    return 'woken';
  }
  if (target.state === 'working') return 'working';
  // Just started and still to take its first prompt: the mail waits and is
  // handed over with that prompt. Restarting it now would lose the prompt.
  if (awaitsFirstPrompt(unprompted.get(target.title)?.at, Date.now())) return 'starting';
  // A worker of the core's is never started again from its conversation:
  // what did not reach it while it worked stays where it is.
  if (await forWorkItem(target)) return 'queued';

  // Idle. Only a background session can be restarted from outside; one a person
  // started in a terminal keeps its mail until that person's next prompt.
  // One Mycroft put to sleep is no longer listed by Claude Code, and is
  // started again from its own conversation all the same.
  //
  // One restart at a time. Two messages arriving together each used to restart
  // the session, which made two processes of the one conversation and a second
  // record with no thread (seen 2026-12-20). The mark is set before anything
  // is waited on, so the second finds it; its mail stays queued and is taken
  // when the restarted turn ends.
  // A restart whose new process never reported is given up on after the same
  // wait as a first prompt, so the session is not left unable to be woken.
  const since = wakingSince.get(target.id);
  if (waking.has(target.id) && since !== undefined && Date.now() - since < FIRST_PROMPT_WAIT_MS)
    return 'starting';
  waking.add(target.id);
  wakingSince.set(target.id, Date.now());
  const agent = (await listAgents()).find((a) => a.sessionId === target.externalId);
  // A session Mycroft started whose process Claude Code no longer lists has
  // gone away by itself (it idled out, or it ended while the server was down
  // and its ending was never heard). It is started again from its own
  // conversation, as one Mycroft put to sleep is. Before this, mail for such a
  // session was parked for a terminal that does not exist and never arrived
  // (seen 2026-12-20: a finished thread's report never reached its parent).
  // What Claude Code itself says is the last word on whether it is at work:
  // the record can be a moment behind (a prompt taken a tenth of a second ago),
  // and restarting a session in that moment throws its turn away (seen
  // 2026-12-20). So can the record read a moment ago, so it is read again.
  const now = await agentSessionService.findById(target.id);
  if (onTurn(agent, now?.state) || now?.state === 'working') {
    waking.delete(target.id);
    const since = now ? { state: now.state, since: now.stateSince } : null;
    return onOwnJob(agent, since, Date.now()) ? 'background' : 'working';
  }
  const ours = agent ? agent.kind === 'background' : target.launch === 'background';
  if (!ours && !revive) {
    waking.delete(target.id);
    return 'queued';
  }
  // Grown past the operator's limit: a fresh session takes over the thread
  // with a handover, instead of this one being restarted with its whole
  // conversation. The mail stays waiting, and is moved to the new session
  // when it is heard from. `waking` stays set until then.
  if (replacer && target.kind === 'claude_code' && target.thread_id !== null) {
    const replaced = await replacer(target, actor).catch(() => false);
    if (replaced) return 'starting';
  }
  // Restarted anyway: what was kept for its next turn goes with it.
  const messages = await busMessageService.findWaitingFor(target.id);
  const rulesFile = target.project_id
    ? await rulesFileFor(target.project_id, target.cwd, target.title)
    : null;
  // Until the new process has taken this prompt it is not restarted again.
  // Marked before the restart is asked for, for the same reason as at a start.
  unprompted.set(target.title, { at: Date.now() });
  const woke = await claudeCode.resume({
    configDir: await quotaService.folderOf(target),
    externalId: target.externalId,
    cwd: target.cwd,
    title: target.title,
    ...(rulesFile ? { rulesFile } : {}),
    prompt: `${await render(messages)}\n${note}`,
    ...(target.permissionMode ? { permissionMode: target.permissionMode } : {}),
  });
  await sessionEventService.create(
    { session_id: target.id, type: 'bus.wake', payload: woke },
    actor,
  );
  if (!woke.ok) {
    waking.delete(target.id);
    unprompted.delete(target.title);
    return 'queued';
  }
  await busMessageService.markDelivered(
    messages.map((m) => m.id),
    actor,
  );
  if (target.awaitingReply)
    await agentSessionService.update(target.id, { awaitingReply: false }, actor);
  return 'woken';
}

/** Run a native session's next turn in the background, with the bus wired in. */
async function runNative(session: Session, prompt: string): Promise<void> {
  const actor = await systemActor();
  const option = session.model ? await modelOptionService.findByName(session.model) : undefined;
  const project = session.project_id
    ? await projectService.findById(session.project_id)
    : undefined;
  if (!option?.endpoint) {
    await agentSessionService.update(
      session.id,
      {
        state: 'idle',
        lastMessage: `Its model "${session.model ?? ''}" is no longer in the catalogue.`,
      },
      actor,
    );
    return;
  }
  const bus: Bus = {
    async send(to, text) {
      const sent = await bridgeService.send({ to, from: session.externalId, text });
      return sent
        ? `Sent to ${sent.to} (${sent.how}).`
        : `Failed: no live session answers to "${to}".`;
    },
    async report(text) {
      await bridgeService.report({ kind: 'result', from: session.externalId, text });
      return 'Reported.';
    },
    async note(text) {
      await bridgeService.note({ from: session.externalId, text });
      return 'Noted.';
    },
    async sessions() {
      const live = await bridgeService.sessions();
      return live.map((s) => `${s.title} (${s.state})`).join('\n') || '(none)';
    },
  };
  await harnessService.run({
    session,
    prompt,
    endpoint: option.endpoint,
    model: option.modelRef,
    ...(project ? { project: project.name } : {}),
    rules: await instructionsService.atStart(session),
    bus,
    takeMail: async () => {
      const fresh = await agentSessionService.findById(session.id);
      return fresh ? take(fresh, actor, true) : null;
    },
    actor,
  });
}
