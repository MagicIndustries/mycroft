import { readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Actor } from '@hodor/core';
import { repoRule } from '@app/shared/agentSession/purpose.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { readContext, transcriptPath } from '../agentSession/transcriptUsage.js';
import { bridgeService } from '../bridge/bridge.service.js';
import { FIRST_PROMPT_WAIT_MS } from '../bridge/firstPrompt.js';
import { busMessageService } from '../busMessage/busMessage.service.js';
import { decisionsService } from '../decisions/decisions.service.js';
import { gitFacts } from '../handover/handover.js';
import { replaceAt } from '../limits/limits.js';
import { limitsService } from '../limits/limits.service.js';
import { operatorQuestionService } from '../operatorQuestion/operatorQuestion.service.js';
import { noteOwn } from '../orchestrator/own.js';
import { projectFolderService } from '../projectFolder/projectFolder.service.js';
import { sessionReplacementService } from '../sessionReplacement/sessionReplacement.service.js';
import { threadService } from '../thread/thread.service.js';
import { threadEntryService } from '../threadEntry/threadEntry.service.js';
import { renderPack, type PackFacts } from './replace.js';
import { splitBackground } from './splitBackground.js';
import { sessionName } from './state.js';
import { prepareWorkspace } from './workspace.js';

// PLACEHOLDER, not measured: how long a fresh session may take to be heard
// from before Mycroft stops waiting for it. Twice the wait for a first prompt.
const GIVE_UP_MS = 2 * FIRST_PROMPT_WAIT_MS;

type Session = NonNullable<Awaited<ReturnType<typeof agentSessionService.findById>>>;

/** The sessions this one took over from, newest first, ending with itself. */
async function lineage(session: Session): Promise<Session[]> {
  const out: Session[] = [session];
  let at = session;
  while (at.replaces_session_id !== null && out.length < 50) {
    const before = await agentSessionService.findById(at.replaces_session_id);
    if (!before) break;
    out.push(before);
    at = before;
  }
  return out;
}

/** The git repos in a thread's folder, with what each has on it since the session began. */
async function reposIn(cwd: string, since: Date): Promise<PackFacts['repos']> {
  let names: string[] = [];
  try {
    names = (await readdir(cwd, { withFileTypes: true }))
      .filter((d) => d.isDirectory() && existsSync(join(cwd, d.name, '.git')))
      .map((d) => d.name);
  } catch {
    return [];
  }
  const out: PackFacts['repos'] = [];
  for (const name of names) {
    const facts = await gitFacts(join(cwd, name), since);
    out.push({
      name,
      branch: facts.branch,
      commits: facts.commits,
      uncommitted: facts.uncommitted,
    });
  }
  return out;
}

export const replaceService = {
  /**
   * Start a fresh session for a thread in place of one that has grown past
   * the operator's limit, instead of restarting it with its whole
   * conversation. Returns false when it is not past the limit (or there is no
   * limit, or no thread), so the caller restarts it as before. The old
   * session stays as it is until the new one is heard from: the bridge then
   * ends it and moves its waiting mail over (see `bridgeService.start`).
   */
  async replaceIfLong(old: Session, actor: Actor): Promise<boolean> {
    if (old.thread_id === null || old.kind !== 'claude_code') return false;
    // A worker of Mycroft's core is ended when its piece is done and is never
    // replaced: a piece that needs another go is given a fresh worker from its
    // order (core/work.service.ts).
    if ((await threadService.findById(old.thread_id))?.kind === 'item') return false;
    // One already under way and not yet heard from: the message waits for it.
    // Given up on after a while, so a fresh session that never came does not
    // leave the thread unable to go on: it is then tried again.
    const pending = await sessionReplacementService.findPendingFrom(old.id);
    if (pending) {
      if (Date.now() - pending.createdAt.getTime() < GIVE_UP_MS) return true;
      await sessionReplacementService.update(
        pending.id,
        { outcome: 'failed', detail: 'The fresh session was never heard from.' },
        actor,
      );
    }
    const limits = await limitsService.inForce();
    if (!limits.session_context_tokens) return false;
    // Read again: the count kept on the row is taken after each turn ends and
    // may not have landed yet.
    const context = (await readContext(old.cwd, old.externalId))?.last ?? old.contextTokens;
    const limit = replaceAt(limits, context);
    if (!limit) return false;
    const thread = await threadService.findById(old.thread_id);
    if (!thread || thread.closedAt !== null) return false;

    const sessions = await agentSessionService.findForThreads([thread.id]);
    const entries = await threadEntryService.findForThreads([thread.id]);
    const children = await threadService.findChildren(thread.id);
    const childSessions = await agentSessionService.findForThreads(children.map((c) => c.id));
    const reports = await busMessageService.findOfKindFrom(
      childSessions.map((s) => s.id),
      'result',
    );
    const saidBy = (threadId: number) => {
      const mine = new Set(childSessions.filter((s) => s.thread_id === threadId).map((s) => s.id));
      const report = reports
        .filter((r) => r.fromSession_id !== null && mine.has(r.fromSession_id))
        .at(-1);
      return (
        report?.body ??
        childSessions.filter((s) => s.thread_id === threadId).at(-1)?.lastMessage ??
        null
      );
    };
    const questions = await operatorQuestionService.findForThreads([thread.id]);
    const decisions = await decisionsService.applying([
      { thread_id: thread.id, project_id: thread.project_id },
    ]);
    const chain = await lineage(old);
    const facts: PackFacts = {
      thread: { title: thread.title, purpose: thread.purpose },
      replaced: {
        title: old.title,
        contextTokens: context,
        limitName: limit.name,
        limitAmount: limit.amount,
      },
      records: chain
        .map((s) => transcriptPath(s.cwd, s.externalId))
        .filter((path) => existsSync(path)),
      asks: entries.filter((e) => e.kind === 'prompt').map((e) => e.body),
      lastSaid: old.lastMessage,
      note: old.note,
      repos: await reposIn(old.cwd, chain.at(-1)?.createdAt ?? old.createdAt),
      children: children
        .filter((c) => c.kind !== 'helper')
        .map((c) => ({
          title: c.title,
          open: c.closedAt === null,
          waitedOn: c.relation === 'blocking',
          said: saidBy(c.id),
        })),
      questions: questions
        .filter((q) => q.status !== 'withdrawn')
        .map((q) => ({
          id: q.id,
          question: q.question,
          answer: q.status === 'open' ? null : (q.answer ?? ''),
        })),
      decisions: decisions.map((d) => ({ title: d.title, decision: d.decision })),
      waiting: (await busMessageService.findQueuedFor(old.id)).length,
    };
    const pack = renderPack(facts);

    // The same standing brief a thread's first session is given: where it
    // works and what it may touch. Asking for the workspace again finds the
    // worktrees already there and changes nothing.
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
    const rule = repoRule(thread.purpose);
    const body = [
      ...('error' in place ? [] : [place.brief]),
      ...(rule ? [rule] : []),
      '',
      ...(await splitBackground(thread, entries)),
      pack,
      'Below is what arrived for this thread just now. Carry on from where the earlier session left off.',
    ].join('\n');

    const record = await sessionReplacementService.create(
      {
        thread_id: thread.id,
        fromSession_id: old.id,
        toSession_id: null,
        contextTokens: context,
        limitName: limit.name,
        limitAmount: limit.amount,
        packChars: body.length,
        outcome: 'started',
        firstCallContext: null,
        detail: null,
      },
      actor,
    );
    const started = await bridgeService.start(
      {
        project_id: thread.project_id,
        title: name,
        task: thread.title.slice(0, 200),
        // The model it was running on, so the work carries on as it was.
        model: old.model ?? thread.model ?? 'default',
        body,
        thread_id: thread.id,
        purpose: old.purpose ?? thread.purpose,
        ...(old.permissionMode ? { permissions: 'ask' as const } : {}),
      },
      actor,
      old.cwd,
      undefined,
      { startedBy: 'mycroft', parent_session_id: null, replaces_session_id: old.id },
    );
    const failed = !started
      ? 'its project no longer exists'
      : 'error' in started
        ? started.error
        : null;
    if (failed) {
      await sessionReplacementService.update(
        record.id,
        { outcome: 'failed', detail: failed.slice(0, 2000) },
        actor,
      );
      void noteOwn({
        kind: 'replace_session',
        thread_id: thread.id,
        session_id: old.id,
        summary: `Could not start a fresh session in place of ${old.title} (${Math.round(context / 1000)}k tokens of conversation): ${failed.slice(0, 200)}. Restarting it as it is.`,
        failed: true,
      });
      return false;
    }
    void noteOwn({
      kind: 'replace_session',
      thread_id: thread.id,
      session_id: old.id,
      summary: `Started a fresh session, ${name}, in place of ${old.title}: its conversation had grown to ${Math.round(context / 1000)}k tokens, past the limit "${limit.name}" (${Math.round(limit.amount / 1000)}k). It was handed the thread's state in ${Math.round(body.length / 1000)}k characters, and where the old conversation is kept.`,
      detail: { replacement_id: record.id, context, pack_chars: body.length },
    });
    return true;
  },
};
