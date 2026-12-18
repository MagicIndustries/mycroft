import { createSystemActor, type Actor } from '@hodor/core';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { decisionService } from '../decision/decision.service.js';
import type { DecisionKind, DecisionScope } from '@app/shared/decision/decision.constants.js';
import { basename } from 'node:path';
import type { DecisionView } from '@app/shared/decision/decisionView.js';
import { projectService } from '../project/project.service.js';
import { projectFolderService } from '../projectFolder/projectFolder.service.js';
import { threadService } from '../thread/thread.service.js';
import { threadWorktreeService } from '../threadWorktree/threadWorktree.service.js';
import { applies, narrower, scopeWords, startingScope } from './scope.js';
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
// Sessions read the decisions that apply to them, so a decision marked wrong
// warns the next session off it, with the operator's note.
//
// Every decision has a scope: how far it applies. A rule, preference, standing
// instruction or assumption starts at the thread it was made in, whatever the
// session thought, and only the operator widens it (see scope.ts). What the
// session asked for is kept beside it, so the operator can see the difference.

/** Each project's parent, for working out lineage and areas. */
async function parents(): Promise<Map<number, number | null>> {
  return new Map((await projectService.findAll()).map((p) => [p.id, p.parent_id]));
}
function lineageOf(project: number | null, up: Map<number, number | null>): number[] {
  const line: number[] = [];
  for (let at = project; at !== null && !line.includes(at); at = up.get(at) ?? null) line.push(at);
  return line;
}

export type DecisionAnswer = { ok: boolean; text: string };

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

export const decisionsService = {
  /** Every decision, newest first, with the names of what it points at. */
  async views(): Promise<DecisionView[]> {
    const rows = await decisionService.findAll();
    const named = async <T>(
      ids: (number | null)[],
      find: (id: number) => Promise<T | undefined>,
    ) => {
      const map = new Map<number, T>();
      for (const id of new Set(ids))
        if (id !== null) {
          const row = await find(id);
          if (row) map.set(id, row);
        }
      return map;
    };
    const projects = new Map((await projectService.findAll()).map((p) => [p.id, p.name]));
    const folders = await named(
      rows.map((r) => r.folder_id),
      (id) => projectFolderService.findById(id),
    );
    const threads = await named(
      rows.map((r) => r.thread_id),
      (id) => threadService.findById(id),
    );
    const sessions = await named(
      rows.map((r) => r.fromSession_id),
      (id) => agentSessionService.findById(id),
    );
    return rows.map((r) => ({
      ...r,
      project: r.project_id === null ? null : (projects.get(r.project_id) ?? null),
      repo:
        r.folder_id === null
          ? null
          : ((path) => (path ? basename(path) : null))(folders.get(r.folder_id)?.path),
      thread: r.thread_id === null ? null : (threads.get(r.thread_id)?.title ?? null),
      session: r.fromSession_id === null ? null : (sessions.get(r.fromSession_id)?.title ?? null),
    }));
  },

  /** A session records a decision it has made. Null when nothing live answers to it. */
  async record(input: {
    from: string;
    title: string;
    kind: DecisionKind;
    decision: string;
    context?: string | undefined;
    consequences?: string | undefined;
    source?: string | undefined;
    scope?: DecisionScope | undefined;
  }): Promise<DecisionAnswer | null> {
    const session = await agentSessionService.resolveLive(input.from);
    if (!session) return null;
    const start = startingScope(input.kind, session.thread_id !== null);
    const scope = input.scope ? narrower(input.scope, start) : start;
    // The repo it was made in, when the thread works in exactly one.
    const trees =
      session.thread_id === null
        ? []
        : await threadWorktreeService.findForThread(session.thread_id);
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
        scope,
        scopeAsked: input.scope ?? null,
        thread_id: session.thread_id,
        folder_id: trees.length === 1 ? (trees[0]?.folder_id ?? null) : null,
      },
      await systemActor(),
    );
    if (session.thread_id !== null) await threadService.announce(session.thread_id);
    const held =
      input.scope && input.scope !== scope
        ? ` You asked for it to apply to ${scopeWords(input.scope)}; only the operator widens a decision.`
        : '';
    return {
      ok: true,
      text: `Recorded as decision #${row.id}. It applies to ${scopeWords(scope)}.${held} It stands as you made it; the operator reviews the log and may mark it wrong.`,
    };
  },

  /** The decisions that apply to a session's work, newest first. Null when nothing live answers to it. */
  async list(from: string): Promise<DecisionAnswer | null> {
    const session = await agentSessionService.resolveLive(from);
    if (!session) return null;
    const up = await parents();
    const top = (project: number) => lineageOf(project, up).at(-1) ?? project;
    const where = {
      thread_id: session.thread_id,
      project_id: session.project_id,
      lineage: lineageOf(session.project_id, up),
    };
    const rows = (await decisionService.findAll()).filter((row) => applies(row, where, top));
    if (rows.length === 0) return { ok: true, text: 'No recorded decision applies to this work.' };
    return { ok: true, text: rows.map(decisionLine).join('\n\n') };
  },
};
