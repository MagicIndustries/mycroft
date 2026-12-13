import { createSystemActor, type Actor } from '@hodor/core';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { decisionService } from '../decision/decision.service.js';
import type { DecisionKind } from '@app/shared/decision/decision.constants.js';
import { decisionLine } from './wording.js';

// The decision log.
//
// Whenever a session settles how something is done or how a product behaves
// (an architecture decision, a new rule, a product behaviour, a process, or an
// assumption it is working from), it records it here. Recording is not asking:
// the decision stands as the session made it, marked unreviewed, until the
// operator reads it and confirms it or marks it wrong. The point is that an
// assumption cannot quietly harden into a rule without having been in front of
// the operator once.
//
// Sessions read their project's log, so a decision marked wrong warns the next
// session off it, with the operator's note.

export type DecisionAnswer = { ok: boolean; text: string };

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

export const decisionsService = {
  /** A session records a decision it has made. Null when nothing live answers to it. */
  async record(input: {
    from: string;
    title: string;
    kind: DecisionKind;
    decision: string;
    context?: string | undefined;
    consequences?: string | undefined;
    source?: string | undefined;
  }): Promise<DecisionAnswer | null> {
    const session = await agentSessionService.resolveLive(input.from);
    if (!session) return null;
    const row = await decisionService.create(
      {
        project_id: session.project_id,
        title: input.title.trim(),
        kind: input.kind,
        context: input.context?.trim() || null,
        decision: input.decision,
        consequences: input.consequences?.trim() || null,
        source: input.source?.trim() || null,
        fromSession_id: session.id,
        review: 'unreviewed',
        reviewNote: null,
        reviewedAt: null,
      },
      await systemActor(),
    );
    return {
      ok: true,
      text: `Recorded as decision #${row.id}. It stands as you made it; the operator reviews the log and may mark it wrong.`,
    };
  },

  /** The decisions of a session's project, newest first. Null when nothing live answers to it. */
  async list(from: string): Promise<DecisionAnswer | null> {
    const session = await agentSessionService.resolveLive(from);
    if (!session) return null;
    const rows = (await decisionService.findAll()).filter(
      (row) => row.project_id === null || row.project_id === session.project_id,
    );
    if (rows.length === 0) return { ok: true, text: 'No decisions are recorded for this project.' };
    return { ok: true, text: rows.map(decisionLine).join('\n\n') };
  },
};
