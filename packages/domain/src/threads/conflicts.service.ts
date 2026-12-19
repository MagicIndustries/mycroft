import { webUrlOf } from '@app/shared/gitLinks.js';
import { repoService } from '../repo/repo.service.js';
import { basename } from 'node:path';
import { createSystemActor, type Actor } from '@hodor/core';
import type { MergeConflict as ConflictRow } from '@app/shared/mergeConflict/mergeConflict.schemas.js';
import type { ConflictView } from '@app/shared/mergeConflict/conflictView.js';
import type { MergeConflictKept } from '@app/shared/mergeConflict/mergeConflict.constants.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { decisionService } from '../decision/decision.service.js';
import { decisionsService } from '../decisions/decisions.service.js';
import { decisionLine } from '../decisions/wording.js';
import { mergeConflictService } from '../mergeConflict/mergeConflict.service.js';
import { noteOwn, own } from '../orchestrator/own.js';
import { projectService } from '../project/project.service.js';
import { projectFolderService } from '../projectFolder/projectFolder.service.js';
import { threadService } from '../thread/thread.service.js';
import { threadEntryService } from '../threadEntry/threadEntry.service.js';
import { threadWorktreeService } from '../threadWorktree/threadWorktree.service.js';
import { arbitrateConflict, type ConflictRuling, type ConflictSide } from './conflictArbiter.js';
import { conflictLine, keptWords, readFiles, unruled } from './conflicts.js';
import { baseOf, git, ownClone } from './workspace.js';

// What sessions say about merge conflicts, and what Mycroft rules on them.
//
// The merge relay keeps a record of every conflict it finds (see
// mergeRelay.service.ts). This is the other half: a session that resolves one
// says what it kept from each side and why, and that goes on the record and
// into the decision log, where the operator reviews it like any other
// decision. A session that cannot keep both sides does not choose a loser: it
// asks here, and Mycroft rules from the records of both threads, or says it
// cannot and has the session take the question to the operator.

export type ConflictAnswer = { ok: boolean; text: string };

// PLACEHOLDER, not measured: how much of each side's diff, and how many of its
// commit subjects, the ruling is shown. Enough for the trial's small files;
// replace with figures from real conflicts once some are on record.
const DIFF_CHARS = 30_000;
const COMMITS_SHOWN = 30;

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  system ??= createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

interface Found {
  record: ConflictRow;
  repo: string;
  /** The default branch's name, or the other thread's title. */
  other: string;
  line: string;
}

async function describe(record: ConflictRow, forThread: number): Promise<Found> {
  const folder = await projectFolderService.findById(record.folder_id);
  const repo = folder ? basename(folder.path) : `repo ${record.folder_id}`;
  const otherId = record.thread_id === forThread ? record.otherThread_id : record.thread_id;
  const other =
    record.against === 'thread'
      ? ((otherId === null ? null : (await threadService.findById(otherId))?.title) ??
        'another thread')
      : 'the default branch';
  return {
    record,
    repo,
    other,
    line: conflictLine({
      id: record.id,
      repo,
      against: record.against,
      other,
      files: readFiles(record.files),
    }),
  };
}

/**
 * The conflict a session means: the one it numbered, or the only one of its
 * thread still waiting for something. An answer in words when there is no
 * such one, or more than one.
 */
async function pick(
  threadId: number,
  id: number | undefined,
  waiting: (record: ConflictRow) => boolean,
): Promise<Found | ConflictAnswer> {
  const mine = await mergeConflictService.findForThread(threadId);
  if (id !== undefined) {
    const record = mine.find((r) => r.id === id);
    return record
      ? describe(record, threadId)
      : { ok: false, text: `This thread has no conflict #${id}.` };
  }
  const open = mine.filter(waiting);
  if (open.length === 1 && open[0]) return describe(open[0], threadId);
  if (open.length === 0)
    return { ok: false, text: 'This thread has no conflict on record that is waiting for this.' };
  const lines = await Promise.all(open.map((r) => describe(r, threadId)));
  return {
    ok: false,
    text: `More than one conflict is waiting. Say which with \`conflict\`:\n${lines.map((l) => `- ${l.line}`).join('\n')}`,
  };
}

const cut = (text: string | null, max: number) =>
  text === null ? '' : text.length > max ? `${text.slice(0, max)}\n[cut short]` : text;

export const conflictsService = {
  /** Conflicts as the console shows them: all of them, or those of some threads. Newest first. */
  async views(threadIds?: number[]): Promise<ConflictView[]> {
    const rows = threadIds
      ? await mergeConflictService.findForThreads(threadIds)
      : await mergeConflictService.findAll();
    if (rows.length === 0) return [];
    const found = async <T>(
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
    const threads = await found(
      rows.flatMap((r) => [r.thread_id, r.otherThread_id]),
      (id) => threadService.findById(id),
    );
    const folders = await found(
      rows.map((r) => r.folder_id),
      (id) => projectFolderService.findById(id),
    );
    const sessions = await found(
      rows.map((r) => r.reportedBy_id),
      (id) => agentSessionService.findById(id),
    );
    const projects = await found(
      [...threads.values()].map((t) => t.project_id),
      (id) => projectService.findById(id),
    );
    const repos = await repoService.findAll();
    return rows.map((r) => {
      const thread = threads.get(r.thread_id);
      const folder = folders.get(r.folder_id);
      // The repo a folder is a checkout of: its project's repo, by name when
      // the project has several.
      const ofProject = folder ? repos.filter((x) => x.project_id === folder.project_id) : [];
      const repoRow =
        ofProject.find((x) => folder && x.name === basename(folder.path)) ?? ofProject[0];
      const project_id = thread?.project_id ?? null;
      return {
        id: r.id,
        thread_id: r.thread_id,
        thread: thread?.title ?? `thread ${r.thread_id}`,
        otherThread_id: r.otherThread_id,
        otherThread:
          r.otherThread_id === null
            ? null
            : (threads.get(r.otherThread_id)?.title ?? `thread ${r.otherThread_id}`),
        project_id,
        project: project_id === null ? null : (projects.get(project_id)?.name ?? null),
        repo: folder ? basename(folder.path) : `repo ${r.folder_id}`,
        repoUrl: webUrlOf(repoRow?.remoteUrl),
        branch: r.branch,
        against: r.against,
        files: readFiles(r.files),
        state: r.state,
        note: r.note,
        createdAt: r.createdAt,
        resolvedAt: r.resolvedAt,
        resolutionSha: r.resolutionSha,
        kept: r.kept,
        whatKept: r.whatKept,
        reasoning: r.reasoning,
        reportedBy:
          r.reportedBy_id === null ? null : (sessions.get(r.reportedBy_id)?.title ?? null),
        asked: r.asked,
        ruling: r.ruling,
        rulingReason: r.rulingReason,
        ruledBy: r.ruledBy,
        unruled: unruled(r.kept, r.ruledBy),
        unexplained: r.state === 'resolved' && r.kept === null,
        decision_id: r.decision_id,
      };
    });
  },

  /** A session says how it resolved a conflict. Null when nothing live answers to it. */
  async report(input: {
    from: string;
    conflict?: number | undefined;
    kept: MergeConflictKept;
    what: string;
    why: string;
    operatorSaid?: string | undefined;
  }): Promise<ConflictAnswer | null> {
    const session = await agentSessionService.resolveLive(input.from);
    if (!session) return null;
    if (session.thread_id === null)
      return { ok: false, text: 'This session works for no thread, so it has no conflicts.' };
    const found = await pick(
      session.thread_id,
      input.conflict,
      (r) => r.kept === null && (r.state === 'open' || r.state === 'resolved'),
    );
    if ('ok' in found) return found;
    const { record } = found;
    const actor = await systemActor();
    // Who decided, when a session asked and Mycroft could not rule: the
    // operator, if they typed in this thread after the question. That is read
    // from the thread's own history, so it does not rest on the session
    // remembering to say so.
    const askedAt = record.askedAt;
    const answered =
      askedAt !== null && record.ruledBy === null
        ? (await threadEntryService.findForThreads([session.thread_id]))
            .filter((e) => e.kind === 'prompt' && e.createdAt > askedAt)
            .map((e) => e.body.trim())
            .join('\n')
        : '';
    const operatorSaid = input.operatorSaid?.trim() || answered || null;
    const ruledBy = operatorSaid ? 'operator' : record.ruledBy;
    const ruling = operatorSaid ?? record.ruling;
    const flagged = unruled(input.kept, ruledBy);

    const title =
      `Conflict #${record.id} in ${found.repo}: ${keptWords(input.kept)}${flagged ? ', with no ruling' : ''}`.slice(
        0,
        200,
      );
    const context = [
      `Files: ${readFiles(record.files).join(', ')}.`,
      `Against: ${record.against === 'main' ? 'the default branch' : `the thread "${found.other}"`}.`,
      ruling
        ? `Ruled by ${ruledBy === 'operator' ? 'the operator' : 'Mycroft'}: ${ruling}${!operatorSaid && record.rulingReason ? ` Reason: ${record.rulingReason}` : ''}`
        : flagged
          ? 'A side was dropped and nobody had ruled on it. The rule is that a session asks first.'
          : null,
    ]
      .filter(Boolean)
      .join('\n');
    const body = {
      project_id: session.project_id,
      title,
      kind: 'conflict' as const,
      context,
      decision: `${input.what.trim()}\nWhy: ${input.why.trim()}`,
      consequences: null,
      source: record.resolutionSha ?? `branch ${record.branch}`,
      fromSession_id: session.id,
    };
    // The same conflict reported again corrects its one line in the log.
    const logged =
      record.decision_id === null
        ? await decisionService.create(
            {
              ...body,
              review: 'unreviewed',
              reviewNote: null,
              reviewedAt: null,
              // How one conflict was settled says nothing about any other work.
              scope: 'thread',
              scopeAsked: null,
              thread_id: session.thread_id,
              folder_id: record.folder_id,
              collectedAt: null,
            },
            actor,
          )
        : await decisionService.update(record.decision_id, body, actor);

    await mergeConflictService.update(
      record.id,
      {
        kept: input.kept,
        whatKept: input.what.trim(),
        reasoning: input.why.trim(),
        reportedBy_id: session.id,
        ruledBy,
        ruling,
        decision_id: logged?.id ?? record.decision_id,
      },
      actor,
    );
    void noteOwn({
      kind: 'conflict',
      thread_id: session.thread_id,
      session_id: session.id,
      summary: `${found.line}: the session ${keptWords(input.kept)}${flagged ? ', WITH NO RULING' : ''}. ${input.what.trim()} Why: ${input.why.trim()}`,
    });
    await threadService.announce(session.thread_id);
    return {
      ok: true,
      text: flagged
        ? `Recorded on conflict #${record.id}, and marked for the operator: you dropped a side's change without a ruling. Next time ask with conflict_ask before choosing.`
        : `Recorded on conflict #${record.id}${logged ? ` and as decision #${logged.id}` : ''}. The operator reviews it and may mark it wrong.`,
    };
  },

  /**
   * A session asks which side should give way. Mycroft rules from the records
   * of both sides, or says it cannot. Null when nothing live answers to it.
   */
  async ask(input: {
    from: string;
    conflict?: number | undefined;
    question: string;
    ours: string;
    theirs: string;
  }): Promise<ConflictAnswer | null> {
    const session = await agentSessionService.resolveLive(input.from);
    if (!session) return null;
    if (session.thread_id === null)
      return { ok: false, text: 'This session works for no thread, so it has no conflicts.' };
    const threadId = session.thread_id;
    const found = await pick(threadId, input.conflict, (r) => r.state === 'open');
    if ('ok' in found) return found;
    const { record } = found;
    const actor = await systemActor();
    const files = readFiles(record.files);

    // Both sides as git has them, in Mycroft's own clone of the repo.
    const folder = await projectFolderService.findById(record.folder_id);
    const clone = folder ? await ownClone(folder.path) : { error: 'no folder' };
    const otherId = record.thread_id === threadId ? record.otherThread_id : record.thread_id;
    const mineTree = await threadWorktreeService.findInFolder(threadId, record.folder_id);
    const theirTree =
      record.against === 'thread' && otherId !== null
        ? await threadWorktreeService.findInFolder(otherId, record.folder_id)
        : undefined;
    const sideOf = async (
      name: string,
      of: number | null,
      ref: string | null,
      against: string | null,
    ): Promise<ConflictSide> => {
      const row = of === null ? null : await threadService.findById(of);
      const entries = of === null ? [] : await threadEntryService.findForThreads([of]);
      const path = 'path' in clone ? clone.path : null;
      const range = path && ref && against ? `${against}...${ref}` : null;
      return {
        name,
        summary: row?.summary ?? null,
        prompts: entries.filter((e) => e.kind === 'prompt').map((e) => e.body),
        commits:
          path && ref && against
            ? (
                (await git(path, 'log', '--format=%h %s', `${against}..${ref}`, '--', ...files)) ??
                ''
              )
                .split('\n')
                .filter(Boolean)
                .slice(0, COMMITS_SHOWN)
            : [],
        diff:
          path && range
            ? cut(await git(path, 'diff', range, '--', ...files), DIFF_CHARS) ||
              'No change to these files on this side.'
            : 'The diff could not be read.',
      };
    };
    const mainRef = 'path' in clone ? await baseOf(clone.path) : null;
    const oursRef = mineTree?.branch ?? null;
    const theirsRef = theirTree?.branch ?? mainRef;
    const asking = await threadService.findById(threadId);
    const ours = await sideOf(asking?.title ?? `thread ${threadId}`, threadId, oursRef, theirsRef);
    // The other side: the other thread, or the default branch with what is
    // known of the thread whose landing brought the conflict about.
    const theirs = await sideOf(
      record.against === 'thread' ? found.other : (mainRef ?? 'the default branch'),
      otherId,
      theirsRef,
      oursRef,
    );
    // What has been decided that bears on either side: a decision kept to one
    // thread counts only when that thread is a side of this conflict.
    const other = otherId === null ? null : await threadService.findById(otherId);
    const decisions = (
      await decisionsService.applying([
        { thread_id: threadId, project_id: session.project_id },
        ...(other ? [{ thread_id: other.id, project_id: other.project_id }] : []),
      ])
    ).map(decisionLine);

    const judged = await own(
      {
        kind: 'conflict',
        thread_id: threadId,
        session_id: session.id,
        doing: `Ruling on ${found.line}`,
      },
      () =>
        arbitrateConflict({
          repo: found.repo,
          files,
          ours,
          theirs,
          question: input.question,
          oursDoes: input.ours,
          theirsDoes: input.theirs,
          decisions,
        }),
      (result) => {
        if (!result.ok)
          return { summary: `Ruling on ${found.line} failed: ${result.out}`, failed: true };
        const a = result.answer;
        return {
          summary:
            a.ruling === 'cannot_tell'
              ? `Could not rule on ${found.line}: ${a.reason} The session was told to ask you.`
              : `Ruled on ${found.line}: ${a.ruling === 'ours' ? "the asking thread's side stands" : a.ruling === 'theirs' ? 'the other side stands' : 'a combination'}. ${a.instruction} Reason: ${a.reason}`,
        };
      },
    );
    const answer: ConflictRuling = judged.ok
      ? judged.answer
      : { ruling: 'cannot_tell', reason: 'The call that makes the ruling failed.' };
    const asked = `${input.question.trim()}\nThis thread's side: ${input.ours.trim()}\nThe other side: ${input.theirs.trim()}`;
    if (answer.ruling === 'cannot_tell') {
      await mergeConflictService.update(
        record.id,
        { asked, askedAt: new Date(), ruling: null, rulingReason: answer.reason, ruledBy: null },
        actor,
      );
      await threadService.announce(threadId);
      return {
        ok: true,
        text: `Mycroft cannot tell from its records which side should give way (${answer.reason}). Do not choose. Ask the operator: end your turn with the question, setting out both options and what each would drop. When they answer, resolve it that way and report with conflict_resolved, giving their answer in operator_said.`,
      };
    }
    const stands =
      answer.ruling === 'ours'
        ? "This thread's change stands and the other side's gives way."
        : answer.ruling === 'theirs'
          ? "The other side's change stands and this thread's gives way."
          : 'Neither stands whole.';
    await mergeConflictService.update(
      record.id,
      {
        asked,
        askedAt: new Date(),
        ruling: `${stands} ${answer.instruction}`,
        rulingReason: answer.reason,
        ruledBy: 'mycroft',
      },
      actor,
    );
    await threadService.announce(threadId);
    return {
      ok: true,
      text: `Mycroft's ruling on conflict #${record.id}: ${stands} ${answer.instruction}\nReason: ${answer.reason}\nResolve it that way, then report with conflict_resolved.`,
    };
  },
};
