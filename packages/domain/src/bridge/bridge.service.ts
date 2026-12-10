import { createSystemActor, type Actor } from '@hodor/core';
import type {
  BridgeHookBody,
  BridgeHookResult,
  BridgeReport,
  BridgeSend,
  BridgeSendResult,
  BridgeSession,
} from '@app/shared/bridge/bridge.schemas.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { busMessageService } from '../busMessage/busMessage.service.js';
import { sessionEventService } from '../sessionEvent/sessionEvent.service.js';
import { claudeCode } from './claudeCode.js';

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
async function take(session: Session, actor: Actor): Promise<string | null> {
  const messages = await busMessageService.findQueuedFor(session.id);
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

/** Find the session a hook is about, registering it on its first event of any kind. */
async function sessionFor(externalId: string, event: string, body: BridgeHookBody, actor: Actor) {
  const known = await agentSessionService.findOne({ externalId });
  if (known || event === 'SessionEnd') return known;

  const agents = await claudeCode.agents();
  const agent = agents.find((a) => a.sessionId === externalId);
  const title = str(body['session_title']) ?? agent?.name ?? externalId.slice(0, 8);
  const launch =
    agent?.kind === 'background' || agent?.kind === 'interactive' ? agent.kind : 'unknown';
  const created = await agentSessionService.create(
    {
      externalId,
      title,
      cwd: str(body['cwd']) ?? '',
      kind: 'claude_code',
      launch,
      state: 'idle',
      machine_id: null,
      lastMessage: null,
      awaitingReply: false,
      lastSeenAt: new Date(),
    },
    actor,
  );

  // Claude Code gives a resumed session a new id. A live session of the same
  // name that Claude Code no longer lists is the one this replaces: it ends,
  // and what it was waiting on moves.
  const previous = (await agentSessionService.findLive()).find(
    (s) =>
      s.title === title && s.id !== created.id && !agents.some((a) => a.sessionId === s.externalId),
  );
  if (!previous) return created;
  await busMessageService.moveQueued(previous.id, created.id, actor);
  await agentSessionService.update(previous.id, { state: 'ended' }, actor);
  held.get(previous.id)?.({});
  return (
    (await agentSessionService.update(
      created.id,
      { awaitingReply: previous.awaitingReply },
      actor,
    )) ?? created
  );
}

export const bridgeService = {
  /** A lifecycle hook from a session. Recorded first, then answered. */
  async hook(event: string, body: BridgeHookBody): Promise<BridgeHookResult> {
    const actor = await systemActor();
    const externalId = str(body['session_id']);
    const session = externalId ? await sessionFor(externalId, event, body, actor) : undefined;
    await sessionEventService.create(
      { session_id: session?.id ?? null, type: `hook.${event}`, payload: body },
      actor,
    );
    if (!session) return {};
    const seen = { lastSeenAt: new Date() };

    // A restarted session is about to be handed a prompt that needs the bus.
    if (event === 'SessionStart' && RESTARTED.has(str(body['source']) ?? ''))
      await toolsConnected(session.externalId);

    if (event === 'SessionEnd') {
      connected.delete(session.externalId);
      await agentSessionService.update(session.id, { ...seen, state: 'ended' }, actor);
      held.get(session.id)?.({});
      return {};
    }

    if (event === 'UserPromptSubmit') {
      await agentSessionService.update(session.id, { ...seen, state: 'working' }, actor);
      const mail = await take(session, actor);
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
      if (!session.awaitingReply) {
        await agentSessionService.update(
          session.id,
          { ...seen, lastMessage, state: 'idle' },
          actor,
        );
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
      }
      return result;
    }

    await agentSessionService.update(session.id, seen, actor);
    return {};
  },

  /** Send a message to a session. Returns null when nothing live answers to `to`. */
  async send(input: BridgeSend): Promise<BridgeSendResult | null> {
    const actor = await systemActor();
    const target = await agentSessionService.resolveLive(input.to);
    if (!target) return null;
    const sender = input.from ? await agentSessionService.resolveLive(input.from) : undefined;

    const message = await busMessageService.create(
      {
        fromSession_id: sender?.id ?? null,
        toSession_id: target.id,
        kind: 'message',
        body: input.text,
        status: 'queued',
        deliveredAt: null,
      },
      actor,
    );
    // The sender now expects an answer — unless this IS the answer, to a session
    // that was waiting on one.
    if (sender && !target.awaitingReply)
      await agentSessionService.update(sender.id, { awaitingReply: true }, actor);

    const how = await deliver(target, actor);
    await sessionEventService.create(
      {
        session_id: target.id,
        type: 'bus.message',
        payload: { message_id: message.id, from: sender?.title ?? 'mycroft', how },
      },
      actor,
    );
    return { to: target.title, how };
  },

  /** Something a session is telling Mycroft itself: a message, or the result of a task. */
  async report(input: BridgeReport): Promise<{ id: number }> {
    const actor = await systemActor();
    const sender = await agentSessionService.resolveLive(input.from);
    const message = await busMessageService.create(
      {
        fromSession_id: sender?.id ?? null,
        toSession_id: null,
        kind: input.kind,
        body: input.text,
        status: 'delivered',
        deliveredAt: new Date(),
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
    return { id: message.id };
  },

  /** A session's bus tools are connected: let its start-up carry on. */
  hello(externalId: string): void {
    connected.add(externalId);
    awaitingTools.get(externalId)?.();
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

async function deliver(target: Session, actor: Actor): Promise<BridgeSendResult['how']> {
  const release = held.get(target.id);
  if (release) {
    const mail = await take(target, actor);
    if (mail) release({ decision: 'block', reason: mail });
    return 'held';
  }
  if (target.state === 'working') return 'working';

  // Idle. Only a background session can be restarted from outside; one a person
  // started in a terminal keeps its mail until that person's next prompt.
  const agent = (await claudeCode.agents()).find((a) => a.sessionId === target.externalId);
  if (agent?.kind !== 'background') return 'queued';
  const messages = await busMessageService.findQueuedFor(target.id);
  const woke = await claudeCode.resume({
    externalId: target.externalId,
    cwd: target.cwd,
    title: target.title,
    prompt: `${await render(messages)}\n${AFTER_RESTART}`,
  });
  await sessionEventService.create(
    { session_id: target.id, type: 'bus.wake', payload: woke },
    actor,
  );
  if (!woke.ok) return 'queued';
  await busMessageService.markDelivered(
    messages.map((m) => m.id),
    actor,
  );
  if (target.awaitingReply)
    await agentSessionService.update(target.id, { awaitingReply: false }, actor);
  return 'woken';
}
