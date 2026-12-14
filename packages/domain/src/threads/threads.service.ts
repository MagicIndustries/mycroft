import type { Actor } from '@hodor/core';
import { SESSION_MODEL_DEFAULT } from '@app/shared/agentSession/agentSession.constants.js';
import type { BridgeDelivery } from '@app/shared/bridge/bridge.constants.js';
import { asTyped, parseLine } from '@app/shared/thread/line.js';
import type {
  ThreadCard,
  ThreadSaid,
  ThreadSay,
  ThreadsOverview,
  ThreadTranscript,
  TranscriptItem,
} from '@app/shared/thread/threadConsole.js';
import type { Thread as ThreadRow } from '@app/shared/thread/thread.schemas.js';
import type { ThreadEntry as ThreadEntryRow } from '@app/shared/threadEntry/threadEntry.schemas.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { bridgeService } from '../bridge/bridge.service.js';
import { consoleService } from '../console/console.service.js';
import { projectService } from '../project/project.service.js';
import { projectFolderService } from '../projectFolder/projectFolder.service.js';
import { threadService } from '../thread/thread.service.js';
import { threadEntryService } from '../threadEntry/threadEntry.service.js';
import { firstTitle, matchByName, sessionName, threadState } from './state.js';
import { titleThread } from './titler.js';
import { isUntrusted, prepareWorkspace, trustAdvice } from './workspace.js';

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

// The framework's own list ceiling (generated queries stop at 200), not a
// figure tuned for threads; older ones need paging, which this does not do yet.
const RECENT = 200;

// Prompts being handed to a session by this process right now, by entry id.
// Held here because the hand-over runs in this process: one that was under way
// when the server stopped is gone, and its entry then shows as not handed over.
const launching = new Set<number>();

const DELIVERY: Record<BridgeDelivery, string> = {
  held: 'Delivered: the session was waiting and has it now.',
  working: 'Sent: it arrives when the session finishes its current turn.',
  woken: 'Sent: the session was idle and has been restarted with it.',
  queued:
    'Queued: the session was started in a terminal, so it arrives with its next prompt there.',
};

const NOT_HANDED = 'It was not handed to a session. Say /go to send it.';

const said = (did: ThreadSaid['did'], thread_id: number | null, message: string): ThreadSaid => ({
  did,
  thread_id,
  message,
});

const latest = (...dates: (Date | null)[]) =>
  new Date(Math.max(...dates.map((d) => d?.getTime() ?? 0)));

async function cards(rows: ThreadRow[], actor: Actor): Promise<ThreadCard[]> {
  const ids = rows.map((r) => r.id);
  const [sessions, entries, board, projects] = await Promise.all([
    agentSessionService.findForThreads(ids),
    threadEntryService.findForThreads(ids),
    consoleService.board(actor),
    projectService.findAll(),
  ]);
  const projectName = new Map(projects.map((p) => [p.id, p.name]));
  const now = new Date();
  return rows.map((row) => {
    const mine = sessions.filter((s) => s.thread_id === row.id && !s.archived);
    const workers = mine.map((s) => ({
      session_id: s.id,
      title: s.title,
      state: s.state,
      needs: s.needs,
      needsNote: s.needsNote,
      line: s.note ?? s.task,
      cwd: s.cwd,
      model: s.model,
    }));
    const sessionIds = new Set(mine.map((s) => s.id));
    const needs = board.needs.filter((n) => sessionIds.has(n.session_id));
    const typed = entries.filter((e) => e.thread_id === row.id);
    const waiting = typed.filter((e) => e.kind === 'prompt' && e.doneAt === null);
    const starting = waiting.some((e) => launching.has(e.id));
    const stuck = waiting.find((e) => !launching.has(e.id));
    const blocked = stuck ? (stuck.outcome ?? NOT_HANDED) : null;
    const activeAt = latest(
      row.lastActivityAt,
      ...mine.flatMap((s) => [s.lastSeenAt, s.stateSince]),
    );
    return {
      ...row,
      project: row.project_id === null ? null : (projectName.get(row.project_id) ?? null),
      workers,
      needs,
      queued: typed.filter((e) => e.kind === 'later' && e.doneAt === null).length,
      blocked,
      activeAt,
      state: threadState(
        {
          closedAt: row.closedAt,
          standing: row.standing,
          activeAt,
          workers,
          needs: needs.length,
          starting,
          blocked: blocked !== null,
          prompted: typed.some((e) => e.kind === 'prompt'),
        },
        now,
      ),
    };
  });
}

/** Note that the thread was touched, and tell open consoles. */
async function touch(threadId: number | null, actor: Actor): Promise<void> {
  if (threadId !== null)
    await threadService.update(threadId, { lastActivityAt: new Date() }, actor);
  await threadService.announce(threadId ?? 0);
}

/**
 * Hand a prompt to the thread's session, starting one when it has none that is
 * still running. What happened is written on the entry; an entry left without
 * `doneAt` is one the operator still has to do something about.
 */
async function launch(thread: ThreadRow, entry: ThreadEntryRow, actor: Actor): Promise<void> {
  launching.add(entry.id);
  const settle = (outcome: string, done: boolean, session_id: number | null = null) =>
    threadEntryService.update(
      entry.id,
      { outcome, doneAt: done ? new Date() : null, ...(session_id ? { session_id } : {}) },
      actor,
    );
  try {
    const sessions = await agentSessionService.findForThreads([thread.id]);
    const live = [...sessions].reverse().find((s) => s.state !== 'ended');
    if (live) {
      const sent = await bridgeService.sendFromOperator(live.id, entry.body, actor);
      if (sent) {
        await settle(DELIVERY[sent.how], true, live.id);
        return;
      }
    }
    if (thread.project_id === null) {
      await settle(
        'It needs a project before a session can start. Say /project and a name.',
        false,
      );
      return;
    }
    // A thread whose earlier session has ended carries on in a new one, which
    // knows nothing of the old: it is told what the thread is and what was asked.
    const earlier = (await threadEntryService.findForThreads([thread.id])).filter(
      (e) => e.kind === 'prompt' && e.id !== entry.id && e.doneAt !== null,
    );
    // The thread works in a place of its own: a worktree of the project's repo.
    const [folder] = await projectFolderService.findForProject(thread.project_id);
    const name = sessionName(thread.id, thread.title, sessions.length);
    const place = folder
      ? await prepareWorkspace(thread.id, name.replace(/^t\d+-/, ''), folder.path)
      : null;
    if (place && 'error' in place) {
      await settle(`Could not make a worktree for this thread: ${place.error}`, false);
      return;
    }
    const body = [
      ...(place?.brief ? [place.brief, ''] : []),
      ...(earlier.length === 0
        ? []
        : [
            `This continues a thread of work called "${thread.title}". Its earlier session has ended. Earlier asks in this thread, oldest first:`,
            ...earlier.map((e) => `- ${e.body}`),
            'The new ask:',
          ]),
      entry.body,
    ].join('\n');
    const started = await bridgeService.start(
      {
        project_id: thread.project_id,
        title: name,
        task: thread.title.slice(0, 200),
        model: SESSION_MODEL_DEFAULT,
        body,
        thread_id: thread.id,
      },
      actor,
      place?.cwd,
    );
    if (!started) await settle('Its project no longer exists. Say /project and a name.', false);
    else if ('error' in started)
      await settle(
        isUntrusted(started.error) && place?.brief
          ? trustAdvice()
          : `Could not start a session: ${started.error}`,
        false,
      );
    else {
      const project = (await projectService.findById(thread.project_id))?.name ?? 'its project';
      await settle(
        `Started the session ${started.title} in ${project}${place?.brief ? `, in its own worktree at ${place.cwd}` : ''}.`,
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

/** A new thread's first moments: name it, file it under a project, start it. */
async function open(thread: ThreadRow, entry: ThreadEntryRow, actor: Actor): Promise<void> {
  launching.add(entry.id);
  let current = thread;
  try {
    const projects = await projectService.findAll();
    const answer = await titleThread({
      text: entry.body,
      projects: projects.map((p) => ({ name: p.name, description: p.description })),
    });
    if (answer.ok) {
      // The operator may have renamed it or filed it while the model was thinking.
      const now = await threadService.findById(thread.id);
      const project = projects.find((p) => p.name === answer.project);
      current =
        (await threadService.update(
          thread.id,
          {
            ...(now?.titledByOperator ? {} : { title: answer.title }),
            ...(now?.project_id === null && project ? { project_id: project.id } : {}),
          },
          actor,
        )) ?? thread;
      await threadService.announce(thread.id);
    }
  } finally {
    // launch() takes the entry over; it is never left marked as in hand here.
    await launch(current, entry, actor);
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

async function startThread(text: string, actor: Actor): Promise<ThreadSaid> {
  const thread = await threadService.create(
    {
      title: firstTitle(text),
      titledByOperator: false,
      project_id: null,
      standing: false,
      summary: null,
      lastActivityAt: new Date(),
      closedAt: null,
    },
    actor,
  );
  const entry = await addEntry(thread.id, 'prompt', text, true, actor);
  void open(thread, entry, actor);
  return said(
    'started',
    thread.id,
    `New thread: "${thread.title}". Naming it and finding its project.`,
  );
}

export const threadsService = {
  /** Every recent thread as the console lists it. */
  async overview(actor: Actor): Promise<ThreadsOverview> {
    return { threads: await cards(await threadService.findRecent(RECENT), actor) };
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
        text: entry.body,
        who,
      });
      if (entry.outcome)
        items.push({
          key: `o${entry.id}`,
          at: entry.doneAt ?? entry.updatedAt ?? entry.createdAt,
          kind: 'mycroft',
          text: entry.outcome,
          who: null,
        });
    };

    if (threadId === undefined) {
      const entries = await threadEntryService.findGeneral(RECENT);
      const titles = new Map((await threadService.findRecent(RECENT)).map((t) => [t.id, t.title]));
      for (const entry of entries)
        add(entry, entry.thread_id === null ? null : (titles.get(entry.thread_id) ?? null));
      return { thread: null, items, history: entries.map((e) => asTyped(e.kind, e.body)) };
    }

    const row = await threadService.findById(threadId);
    if (!row) return null;
    const [card] = await cards([row], actor);
    if (!card) return null;
    const entries = await threadEntryService.findForThreads([threadId]);
    for (const entry of entries) add(entry, null);
    // The operator's own lines are already in the list as entries; a session's
    // record of receiving the same words is not shown a second time.
    const typed = entries.map((e) => e.body.trim());
    const echoes = (text: string) => typed.some((body) => text.includes(body));
    for (const session of await agentSessionService.findForThreads([threadId])) {
      const timeline = await bridgeService.timeline(session.id, RECENT);
      for (const item of timeline?.items ?? []) {
        const fromOperator =
          item.kind === 'prompt' || (item.kind === 'received' && item.peer === 'mycroft');
        if (fromOperator && echoes(item.text)) continue;
        items.push({
          key: `s${session.id}-${item.key}`,
          at: item.at,
          kind: item.kind,
          text: item.text,
          who: item.kind === 'received' || item.kind === 'sent' ? item.peer : session.title,
        });
      }
    }
    items.sort((a, b) => a.at.getTime() - b.at.getTime() || a.key.localeCompare(b.key));
    return { thread: card, items, history: entries.map((e) => asTyped(e.kind, e.body)) };
  },

  /** A line typed at the prompt. The answer says what Mycroft did with it. */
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

    if (line.do === 'focus')
      return target
        ? said('focus', target.id, `On "${target.title}".`)
        : said('error', null, 'Name a thread to focus on.');

    if (line.do === 'prompt') {
      if (!target || line.fresh) return startThread(line.text, actor);
      if (target.closedAt)
        return said('error', target.id, `"${target.title}" is closed. Say /reopen first.`);
      const entry = await addEntry(target.id, 'prompt', line.text, viaGeneral, actor);
      void launch(target, entry, actor);
      return said('sent', target.id, `Sent to "${target.title}".`);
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
        (e) => e.doneAt === null && e.kind !== 'note' && !launching.has(e.id),
      );
      if (!next) return said('error', target.id, `Nothing is waiting on "${target.title}".`);
      void launch(target, next, actor);
      return said('sent', target.id, `Sending on: ${firstTitle(next.body)}`);
    }

    // What is left changes the thread itself, so it needs one.
    if (!target) return said('error', null, `/${line.do} needs a thread: focus one, or use @name.`);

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
      await touch(target.id, actor);
      const entries = await threadEntryService.findForThreads([target.id]);
      const waiting = entries.filter(
        (e) => e.kind === 'prompt' && e.doneAt === null && !launching.has(e.id),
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

    if (line.do === 'done') {
      await threadService.update(target.id, { closedAt: new Date() }, actor);
      await touch(target.id, actor);
      const live = (await agentSessionService.findForThreads([target.id])).filter(
        (s) => s.state !== 'ended',
      ).length;
      return said(
        'changed',
        target.id,
        `Closed "${target.title}".${live > 0 ? ` It still has ${live === 1 ? 'a session' : `${live} sessions`} open; end ${live === 1 ? 'it' : 'them'} under Sessions.` : ''}`,
      );
    }

    await threadService.update(target.id, { closedAt: null }, actor);
    await touch(target.id, actor);
    return said('changed', target.id, `Reopened "${target.title}".`);
  },
};
