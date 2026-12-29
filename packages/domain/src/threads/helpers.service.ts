import { type Actor, createSystemActor } from '@hodor/core';
import { helperPurpose } from '@app/shared/agentSession/purpose.js';
import { authService } from '../auth/auth.service.js';
import { sessionEventService } from '../sessionEvent/sessionEvent.service.js';
import { threadService } from '../thread/thread.service.js';
import { open, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { type HelperWord, helperWords } from './helperWords.js';
import { subAgentsOf } from './subAgents.js';

// A helper is an agent a session starts inside itself. Each one is a thread of
// its own under the thread its session works for, so the list of threads shows
// everything a thread set off, and selecting it shows what it did. It has no
// session: it opens when Claude Code says the helper started and closes when
// it says it stopped, or when its session ends.

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  system ??= createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

// A title has to fit one line of the thread list; a display length.
const TITLE = 80;

interface OfSession {
  id: number;
  thread_id: number | null;
  project_id: number | null;
}

// PLACEHOLDER, not measured: how much of a helper's record is read for its
// words. The largest seen so far were a few hundred KB; a longer one is read
// from its end, where the latest words are.
const RECORD_BYTES = 4 * 1024 * 1024;

const text = (value: unknown) => (typeof value === 'string' && value !== '' ? value : null);

export const helpersService = {
  /**
   * What a helper said, oldest first, from the record Claude Code keeps of it
   * on this machine. When that record cannot be read (it was cleared, or the
   * helper ran on another machine) its last words alone are given, from what
   * Claude Code reported when it stopped. Empty when neither is known.
   */
  async wordsOf(sessionId: number, key: string): Promise<HelperWord[]> {
    const events = (await sessionEventService.findSubAgentEvents([sessionId])).filter(
      (e) => (e.payload as { agent_id?: unknown } | null)?.agent_id === key,
    );
    const payloads = events.map((e) => (e.payload ?? {}) as Record<string, unknown>);
    const own = payloads.map((p) => text(p['agent_transcript_path'])).find((p) => p !== null);
    const sessions = payloads.map((p) => text(p['transcript_path'])).find((p) => p !== null);
    // Where Claude Code puts a helper's record beside its session's.
    const path =
      own ??
      (sessions ? join(sessions.replace(/\.jsonl$/, ''), 'subagents', `agent-${key}.jsonl`) : null);
    // Its last words, as Claude Code reported them when it stopped. They are
    // often handed back by a tool call and so are not among the words in its
    // record: they are added when they are not already there.
    const stopped = events.findLast((e) => e.type === 'hook.SubagentStop');
    const last = text(
      (stopped?.payload as { last_assistant_message?: unknown } | null)?.last_assistant_message,
    );
    const closing: HelperWord[] =
      stopped && last ? [{ key: `w-last-${stopped.id}`, at: stopped.createdAt, text: last }] : [];
    let words: HelperWord[] = [];
    if (path) {
      try {
        const size = (await stat(path)).size;
        const file = await open(path, 'r');
        try {
          const from = Math.max(0, size - RECORD_BYTES);
          const read = Buffer.alloc(size - from);
          await file.read(read, 0, read.length, from);
          words = helperWords(read.toString('utf8'));
        } finally {
          await file.close();
        }
      } catch {
        // The record cannot be read (cleared, or on another machine): its last words alone.
      }
    }
    return words.some((word) => word.text === last?.trim()) ? words : [...words, ...closing];
  },

  /** Claude Code says a session started a helper: open its thread. */
  async started(session: OfSession, key: string | null, type: string | null): Promise<void> {
    if (session.thread_id === null || !key || !type) return;
    if (await threadService.findHelper(session.id, key)) return;
    // What it was asked to do is in the tool call that launched it.
    const known = subAgentsOf(await sessionEventService.findSubAgentEvents([session.id])).find(
      (a) => a.id === key,
    );
    const made = await threadService.create(
      {
        title: (known?.task ?? `${type} helper`).slice(0, TITLE),
        titledByOperator: false,
        pinOrder: null,
        project_id: session.project_id,
        standing: false,
        summary: type,
        lastActivityAt: new Date(),
        closedAt: null,
        parent_id: session.thread_id,
        // Its session waits for it.
        relation: 'blocking',
        splitFrom: null,
        splitBy: 'session',
        model: null,
        owner: 'operator',
        origin: 'agent',
        origin_session_id: session.id,
        purpose: helperPurpose(type),
        kind: 'helper',
        helperKey: key,
        attention: null,
        stoppedAt: null,
        seenAt: null,
        resultWakes: false,
        core: false,
      },
      await systemActor(),
    );
    await threadService.announce(made.id);
  },

  /** Claude Code says a helper stopped: its thread is finished. */
  async stopped(session: { id: number }, key: string | null): Promise<void> {
    if (!key) return;
    const helper = await threadService.findHelper(session.id, key);
    if (!helper || helper.closedAt) return;
    await threadService.update(
      helper.id,
      { closedAt: new Date(), lastActivityAt: new Date() },
      await systemActor(),
    );
    await threadService.announce(helper.id);
  },

  /** A session has ended: a helper cannot outlive it. */
  async sessionEnded(sessionId: number): Promise<void> {
    for (const helper of await threadService.findOpenHelpers(sessionId)) {
      await threadService.update(helper.id, { closedAt: new Date() }, await systemActor());
      await threadService.announce(helper.id);
    }
  },
};
