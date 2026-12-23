import { createSystemActor, type Actor } from '@hodor/core';
import type { BridgeSplitPropose } from '@app/shared/bridge/bridge.schemas.js';
import { parseLine } from '@app/shared/thread/line.js';
import type {
  ThreadSaid,
  ThreadSuggest,
  ThreadSuggested,
} from '@app/shared/thread/threadConsole.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { modelOptionService } from '../modelOption/modelOption.service.js';
import { threadService } from '../thread/thread.service.js';
import { threadEntryService } from '../threadEntry/threadEntry.service.js';
import { threadNudgeService } from '../threadNudge/threadNudge.service.js';
import { own } from '../orchestrator/own.js';
import { analyzeSplit } from './splitAnalyzer.js';
import { limitsService } from '../limits/limits.service.js';
import { carriedIds, nudgeView, splitOff } from './threads.service.js';

// Suggestions to split a thread or rename it. Two things make them: Mycroft,
// looking at what the operator is typing while they type it, and a session
// that sees its work leaving the thread's scope. Neither ever does it: the
// suggestion waits to be taken or waved away, and what the operator did with
// each one is kept. That record is what the check is shown next time, so it
// learns where this operator draws the line. It is the first of the things
// Mycroft keeps about how one operator works.

// PLACEHOLDERS, none measured. They limit how often the check runs and how
// often a suggestion is put in front of the operator. Replace them from the
// record of suggestions taken and ignored once there is one.
/** A draft shorter than this says too little to analyze. */
export const MIN_WORDS = 6;
/** After a suggestion in a thread was ignored or waved away, none is made there for this long. */
export const QUIET_AFTER_NO_MS = 10 * 60 * 1000;
/** How many of the operator's earlier answers the check is shown. */
const EXAMPLES = 12;
/** How many of the thread's latest prompts the check is shown. */
const PROMPTS_SHOWN = 12;

// Machines are not users, so a session's suggestion is the System user's write.
let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

// Threads being checked by this process right now: one check at a time each.
const checking = new Set<number>();

const said = (did: ThreadSaid['did'], thread_id: number | null, message: string): ThreadSaid => ({
  did,
  thread_id,
  message,
});

export const threadNudgesService = {
  /**
   * Look at what is being typed into a thread and say whether it should be a
   * thread of its own, or the thread renamed. Null is the usual answer.
   */
  async suggest(input: ThreadSuggest, actor: Actor): Promise<ThreadSuggested> {
    const nothing = { nudge: null };
    const line = parseLine(input.text);
    // Only a plain prompt for the thread in focus is looked at: a command, a
    // note or a line addressed elsewhere already says where it belongs.
    if (line.do !== 'prompt' || line.fresh || line.to !== null) return nothing;
    if (line.text.split(/\s+/).length < MIN_WORDS) return nothing;
    if (checking.has(input.thread_id)) return nothing;

    const thread = await threadService.findById(input.thread_id);
    if (!thread || thread.closedAt) return nothing;
    const last = await threadNudgeService.findLastSettled(thread.id);
    if (
      last &&
      (last.outcome === 'ignored' || last.outcome === 'dismissed') &&
      Date.now() - (last.updatedAt ?? last.createdAt).getTime() < QUIET_AFTER_NO_MS
    )
      return nothing;
    const prompts = (await threadEntryService.findForThreads([thread.id]))
      .filter((e) => e.kind === 'prompt')
      .slice(-PROMPTS_SHOWN);
    // A thread nothing has been asked in yet has no line of work to leave.
    if (prompts.length === 0) return nothing;

    checking.add(thread.id);
    const began = Date.now();
    try {
      const answered = await threadNudgeService.findAnswered(actor.id, EXAMPLES);
      const titles = new Map<number, string>();
      for (const a of answered)
        if (!titles.has(a.thread_id))
          titles.set(a.thread_id, (await threadService.findById(a.thread_id))?.title ?? '');
      const judged = await own(
        {
          kind: 'check_draft',
          thread_id: thread.id,
          doing: 'Looking at a draft',
          detail: { draft: line.text.slice(0, 300) },
        },
        () =>
          analyzeSplit({
            title: thread.title,
            summary: thread.summary,
            prompts: prompts.map((p) => p.body),
            draft: line.text,
            examples: answered.map((a) => ({
              thread: titles.get(a.thread_id) ?? '',
              draft: a.draft,
              suggested: a.kind === 'rename' ? `rename to ${a.title}` : `new thread ${a.title}`,
              outcome: a.outcome,
            })),
          }),
        (j) =>
          !j.ok
            ? { summary: `Could not analyze a draft: ${j.out.slice(0, 300)}`, failed: true }
            : {
                summary:
                  j.answer.verdict === 'same'
                    ? 'Looked at a draft being typed: the same work'
                    : j.answer.verdict === 'broader'
                      ? `Looked at a draft being typed: the work has grown, a better name would be "${j.answer.title}"`
                      : `Looked at a draft being typed: different work, which could be its own thread "${j.answer.title}"`,
              },
      );
      // A suggestion made from an earlier look at this draft is replaced by
      // this one, or taken back when the draft no longer supports it.
      const pending = (await threadNudgeService.findPending([thread.id])).filter(
        (n) => n.source === 'typing',
      );
      if (!judged.ok) return { nudge: pending[0] ? nudgeView(pending[0]) : null };
      // The operator answered a suggestion here while this look was under way
      // (the check takes seconds; a key press does not). What it was looking
      // at has been dealt with, so its answer is dropped.
      const since = await threadNudgeService.findLastSettled(thread.id);
      if (
        since &&
        since.outcome !== 'withdrawn' &&
        (since.updatedAt ?? since.createdAt).getTime() >= began
      )
        return nothing;
      const answer = judged.answer;
      const same = (n: (typeof pending)[number]) =>
        answer.verdict !== 'same' && n.kind === (answer.verdict === 'broader' ? 'rename' : 'split');
      const kept = pending.find(same);
      for (const old of pending)
        if (old !== kept) await threadNudgeService.update(old.id, { outcome: 'withdrawn' }, actor);
      if (answer.verdict === 'same') {
        if (pending.length > 0) await threadService.announce(thread.id);
        return nothing;
      }
      // The same kind of suggestion is already showing: leave it as it reads,
      // so it does not change under the operator while they type.
      if (kept) {
        await threadNudgeService.update(kept.id, { draft: line.text }, actor);
        return { nudge: nudgeView(kept) };
      }
      if (answer.verdict === 'broader' && answer.title === thread.title) return nothing;
      const nudge = await threadNudgeService.create(
        {
          thread_id: thread.id,
          kind: answer.verdict === 'broader' ? 'rename' : 'split',
          source: 'typing',
          title: answer.title,
          relation: answer.verdict === 'different' ? answer.relation : null,
          reason: answer.reason || null,
          draft: line.text,
          carried:
            answer.verdict === 'different'
              ? answer.carried.map((n) => prompts[n - 1]?.id).filter((id) => id !== undefined)
              : null,
          outcome: 'pending',
          child_id: null,
          session_id: null,
          model: null,
          purpose: null,
          resultWakes: false,
        },
        actor,
      );
      await threadService.announce(thread.id);
      return { nudge: nudgeView(nudge) };
    } finally {
      checking.delete(thread.id);
    }
  },

  /** Do what a suggestion says. */
  async take(id: number, actor: Actor): Promise<ThreadSaid> {
    const nudge = await threadNudgeService.findById(id);
    if (!nudge || nudge.outcome !== 'pending')
      return said('error', nudge?.thread_id ?? null, 'That suggestion is no longer open.');
    const thread = await threadService.findById(nudge.thread_id);
    if (!thread) return said('error', null, 'That thread no longer exists.');

    if (nudge.kind === 'rename') {
      await threadService.update(
        thread.id,
        { title: nudge.title, titledByOperator: true, lastActivityAt: new Date() },
        actor,
      );
      await threadNudgeService.update(nudge.id, { outcome: 'taken' }, actor);
      await threadService.announce(thread.id);
      return said('changed', thread.id, `Renamed to "${nudge.title}".`);
    }

    const wanted = new Set(carriedIds(nudge));
    const carried = (await threadEntryService.findForThreads([thread.id])).filter((e) =>
      wanted.has(e.id),
    );
    const bySession = nudge.source === 'session';
    const child = await splitOff(
      thread,
      {
        relation: nudge.relation ?? 'blocking',
        by: bySession ? 'session' : 'suggestion',
        why: nudge.reason ?? nudge.draft,
        title: nudge.title,
        // A session wrote the new thread's first prompt itself. The operator's
        // own unsent line goes with them to the new thread, to be finished there.
        prompt: bySession ? nudge.draft : null,
        carried,
        model: nudge.model,
        session_id: nudge.session_id,
        purpose: nudge.purpose,
        resultWakes: nudge.resultWakes,
      },
      actor,
    );
    await threadNudgeService.update(nudge.id, { outcome: 'taken', child_id: child.id }, actor);
    await threadService.announce(thread.id);
    return bySession
      ? said('started', thread.id, `Started "${child.title}" as a thread of its own.`)
      : said(
          'focus',
          child.id,
          `Now in the new thread "${child.title}"${carried.length > 0 ? `, with ${carried.length} earlier ${carried.length === 1 ? 'prompt' : 'prompts'} carried over` : ''}. Keep typing.`,
        );
  },

  /** Wave a suggestion away. */
  async drop(id: number, actor: Actor): Promise<ThreadSaid> {
    const nudge = await threadNudgeService.findById(id);
    if (!nudge || nudge.outcome !== 'pending')
      return said('error', nudge?.thread_id ?? null, 'That suggestion is no longer open.');
    await threadNudgeService.update(nudge.id, { outcome: 'dismissed' }, actor);
    await threadService.announce(nudge.thread_id);
    return said('changed', nudge.thread_id, 'Left as it is.');
  },

  /** A session saying a line of work should be a thread of its own. Null for an unknown session. */
  async propose(input: BridgeSplitPropose) {
    const session = await agentSessionService.resolveLive(input.from);
    if (!session) return null;
    if (session.thread_id === null)
      return {
        ok: false,
        text: 'This session does not belong to a thread, so there is nothing to split.',
      };
    if (input.model && !(await modelOptionService.findByName(input.model))?.enabled)
      return {
        ok: false,
        text: `Mycroft has no model called "${input.model}" enabled. Leave the model out, or name one of: ${(await modelOptionService.findEnabled()).map((m) => m.name).join(', ')}.`,
      };
    const actor = await systemActor();
    const nudge = await threadNudgeService.create(
      {
        thread_id: session.thread_id,
        kind: 'split',
        source: 'session',
        title: input.title,
        relation: input.relation,
        reason: input.reason,
        draft: input.ask,
        carried: null,
        outcome: 'pending',
        child_id: null,
        session_id: session.id,
        model: input.model ?? null,
        purpose: input.purpose ?? null,
        resultWakes: input.continue_with_result === true,
      },
      actor,
    );
    // The operator's rule: work split out of a thread they started begins at
    // once, shown as it happens. A thread that a session's split made does not
    // start more threads by itself; that waits for them, until there are limits
    // on how much work may run.
    const thread = await threadService.findById(session.thread_id);
    // The check and the start it allows run with no other split of the same
    // thread tree between them, so several quick proposals see each other.
    const began =
      thread && thread.owner === 'operator'
        ? await limitsService.oneSplitAtATime(thread, async () => {
            if ((await limitsService.forSplit(thread)) !== null) return false;
            const taken = await threadNudgesService.take(nudge.id, actor);
            if (taken.did === 'error') return false;
            await threadNudgeService.update(nudge.id, { outcome: 'started' }, actor);
            return true;
          })
        : false;
    if (began)
      return {
        ok: true,
        text:
          input.relation === 'blocking'
            ? 'Started in a thread of its own; its result will be sent to you. Do not do that work here; carry on with whatever does not depend on it.'
            : 'Started in a thread of its own. It is not yours to do here.',
      };
    await threadService.announce(session.thread_id);
    return {
      ok: true,
      text:
        input.relation === 'blocking'
          ? 'Put to the operator. If they take it, the work starts in a thread of its own and its result is sent to you. Do not do that work here; carry on with whatever does not depend on it.'
          : 'Put to the operator. If they take it, the work starts in a thread of its own. It is not yours to do here.',
    };
  },
};
