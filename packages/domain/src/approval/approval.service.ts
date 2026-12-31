import type { Actor } from '@hodor/core';
import { approvalRepository as repo } from './approval.repository.js';
import { approvalServiceBase as base } from './approval.service.base.js';

// Owned forever — hodor never touches this file.
//
// An approval is one thing a session asked permission to do, answered from
// the console instead of at the session's own prompt. Claude Code asks through
// its PermissionRequest hook, and that hook's request is held open here until
// someone answers, so a waiting approval is an open HTTP request against THIS
// process: a restart drops it, and the session falls back to its own prompt.

export type ApprovalAnswer = { decision: 'allow' | 'deny'; message: string | null };
/** How a wait ended: answered, the session stopped waiting, or nobody answered in time. */
export type ApprovalOutcome = ApprovalAnswer | 'gone' | 'timeout';

// PLACEHOLDER, not measured: how long a session's request is held for an
// answer before it is refused and the session told to carry on or hand back
// (bridge.service.ts). It has to stay
// under the hook's own timeout in the plugin's hooks.json (3600 seconds, also
// a placeholder). Replace both from how long real approvals take to answer.
const APPROVAL_WAIT_MS = 58 * 60_000;

// How much of a command or a path a card shows; a display length.
const SUMMARY = 300;

const waiting = new Map<number, (answer: ApprovalAnswer) => void>();

const text = (value: unknown) => (typeof value === 'string' ? value : null);

/** One line saying what is being asked for, from the tool's own input. */
export function summarise(tool: string, input: unknown): string {
  const fields = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const what =
    text(fields['command']) ??
    text(fields['file_path']) ??
    text(fields['url']) ??
    text(fields['path']) ??
    JSON.stringify(input ?? {});
  const line = `${tool}: ${what.replace(/\s+/g, ' ').trim()}`;
  return line.length > SUMMARY ? `${line.slice(0, SUMMARY - 1)}…` : line;
}

export const approvalService = {
  ...base,
  // -- custom domain methods below --
  findPending: () => repo.findPending(),

  /** Is a session's request still open here, so that an answer can reach it? */
  isHeld: (id: number) => waiting.has(id),

  /** Record what a session is asking for. */
  open(input: { session_id: number; tool: string; input: unknown }, actor: Actor) {
    return base.create(
      {
        session_id: input.session_id,
        tool: input.tool,
        summary: summarise(input.tool, input.input),
        input: input.input ?? {},
        status: 'pending',
        message: null,
        decidedAt: null,
      },
      actor,
    );
  },

  /**
   * Wait for an answer. `gone` resolves when the session's request is dropped
   * from its end: it was answered at its own prompt, or the session stopped.
   */
  wait(id: number, gone: Promise<void>, waitMs = APPROVAL_WAIT_MS): Promise<ApprovalOutcome> {
    return new Promise<ApprovalOutcome>((resolve) => {
      const finish = (outcome: ApprovalOutcome) => {
        clearTimeout(timer);
        waiting.delete(id);
        resolve(outcome);
      };
      const timer = setTimeout(() => finish('timeout'), waitMs);
      waiting.set(id, finish);
      void gone.then(() => {
        if (waiting.has(id)) finish('gone');
      });
    });
  },

  /**
   * Answer a pending approval. Null when there is none; an error when it was
   * already answered or the session is no longer waiting here for it.
   */
  async decide(id: number, answer: ApprovalAnswer, actor: Actor) {
    const row = await base.findById(id);
    if (!row) return null;
    if (row.status !== 'pending') return { error: 'That was already answered.' };
    const release = waiting.get(id);
    if (!release) {
      await base.update(id, { status: 'withdrawn' }, actor);
      return {
        error: 'The session is no longer waiting on the console for this. Answer it at its prompt.',
      };
    }
    const updated = await base.update(
      id,
      {
        status: answer.decision === 'allow' ? 'allowed' : 'denied',
        message: answer.message,
        decidedAt: new Date(),
      },
      actor,
    );
    release(answer);
    return updated;
  },

  /** The session stopped waiting here: the request is no longer the console's to answer. */
  async withdraw(id: number, actor: Actor) {
    const row = await base.findById(id);
    if (row?.status === 'pending') await base.update(id, { status: 'withdrawn' }, actor);
  },
};
