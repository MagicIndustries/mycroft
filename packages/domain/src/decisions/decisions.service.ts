import { createSystemActor, type Actor } from '@hodor/core';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { decisionService } from '../decision/decision.service.js';
import type { DecisionKind, DecisionScope } from '@app/shared/decision/decision.constants.js';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join, relative } from 'node:path';
import type { DecisionCollected } from '@app/shared/decision/decisionView.js';
import { noteOwn } from '../orchestrator/own.js';
import {
  fresh,
  notesFolderName,
  notSaidBefore,
  quoted,
  readAdr,
  readNote,
  versionOf,
  type Found,
} from './collect.js';
import { extractRules } from './extractRules.js';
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

// Where decisions and rules already written down are looked for in a repo.
// Files of instructions are read by a model; decision records by rule.
const INSTRUCTION_FILES = ['CLAUDE.md', 'AGENTS.md', 'CONSTITUTION.md'];
const RULES_FOLDER = join('.claude', 'rules');
const RECORD_FOLDERS = ['docs/adr', 'docs/adrs', 'docs/decisions', 'adr', 'decisions'];

/** The markdown files directly in a folder, by full path; none when it is not there. */
async function markdownIn(folder: string): Promise<string[]> {
  try {
    return (await readdir(folder, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.md'))
      .map((entry) => join(folder, entry.name))
      .sort();
  } catch {
    return [];
  }
}

export const decisionsService = {
  /**
   * Read a project's repos on this machine for decisions and rules already
   * written down, and put the ones not yet in the register into it. They come
   * in unreviewed, applying to the project, with the file they came from.
   * Nothing is changed in the repos. Null when there is no such project.
   */
  async collect(projectId: number, actor: Actor): Promise<DecisionCollected | null> {
    const project = await projectService.findById(projectId);
    if (!project) return null;
    const files: string[] = [];
    let found = 0;
    let added = 0;
    const existing = (await decisionService.findAll()).filter((d) => d.project_id === projectId);
    const keep = async (items: Found[], folderId: number) => {
      found += items.length;
      const news = fresh(items, existing);
      for (const item of news) {
        const row = await decisionService.create(
          {
            project_id: projectId,
            title: item.title,
            kind: item.kind,
            context: item.context,
            decision: item.decision,
            consequences: null,
            source: item.source,
            fromSession_id: null,
            review: 'unreviewed',
            reviewNote: null,
            reviewedAt: null,
            // It is written in the project's own repo, so it already holds there.
            scope: 'project',
            scopeAsked: null,
            thread_id: null,
            folder_id: folderId,
            collectedAt: new Date(),
          },
          actor,
        );
        existing.push(row);
      }
      added += news.length;
      return news.length;
    };

    for (const folder of await projectFolderService.findForProject(projectId)) {
      if (!existsSync(folder.path)) {
        files.push(`${folder.path}: not on this machine`);
        continue;
      }
      const name = basename(folder.path);
      const read = (path: string) => readFile(path, 'utf8').catch(() => null);
      // Instruction files already read in this folder: a rule one of them says is not taken again from the next.
      const readSoFar: string[] = [];
      for (const path of [
        ...INSTRUCTION_FILES.map((file) => join(folder.path, file)),
        ...(await markdownIn(join(folder.path, RULES_FOLDER))),
      ]) {
        const text = await read(path);
        if (text === null || text.trim() === '') continue;
        const source = `${name}/${relative(folder.path, path)}`;
        const mine = existing.filter((d) => d.source === source).map((d) => quoted(d.context));
        // Read before and not changed since: nothing new can be in it.
        if (mine.some((q) => q?.version === versionOf(text))) {
          files.push(`${source}: already collected and not changed since`);
          readSoFar.push(text);
          continue;
        }
        const read_ = await extractRules(text, source);
        if (!read_.ok) {
          files.push(`${source}: could not be read for rules (${read_.out.slice(0, 200)})`);
          continue;
        }
        const dropped = read_.offered - read_.found.length;
        const unsaid = notSaidBefore(
          read_.found,
          readSoFar,
          existing.flatMap((d) => ((q) => (q ? [q.quote] : []))(quoted(d.context))),
        );
        const repeats = read_.found.length - unsaid.length;
        readSoFar.push(text);
        files.push(
          `${source}: ${read_.found.length} rule(s), ${await keep(unsaid, folder.id)} new${repeats > 0 ? `; ${repeats} already said in another file or collected before` : ''}${dropped > 0 ? `; ${dropped} left out because their quote was not in the file` : ''}`,
        );
      }
      for (const dir of RECORD_FOLDERS)
        for (const path of await markdownIn(join(folder.path, dir))) {
          const text = await read(path);
          const source = `${name}/${relative(folder.path, path)}`;
          const record = text === null ? null : readAdr(text, source);
          if (record)
            files.push(
              `${source}: a decision record, ${(await keep([record], folder.id)) ? 'new' : 'already in the register'}`,
            );
        }
      // The notes Claude Code keeps for sessions started in this folder.
      const notes = join(homedir(), '.claude', 'projects', notesFolderName(folder.path), 'memory');
      const noted: Found[] = [];
      for (const path of await markdownIn(notes)) {
        const text = await read(path);
        const note = text === null ? null : readNote(text, `notes for ${name}/${basename(path)}`);
        if (note) noted.push(note);
      }
      if (noted.length > 0)
        files.push(
          `notes for ${name}: ${noted.length} note(s), ${await keep(noted, folder.id)} new`,
        );
    }
    void noteOwn({
      kind: 'other',
      summary: `Collected decisions and rules already written down for "${project.name}": ${found} found, ${added} new to the register.`,
    });
    return { files, found, added };
  },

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
        collectedAt: null,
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

  /**
   * The decisions that apply to work in the given places: a decision counts
   * when it applies to any one of them. A conflict has two sides, and what was
   * settled in either side's thread bears on it.
   */
  async applying(
    places: { thread_id: number | null; project_id: number | null }[],
  ): Promise<Awaited<ReturnType<typeof decisionService.findAll>>> {
    const up = await parents();
    const top = (project: number) => lineageOf(project, up).at(-1) ?? project;
    const wheres = places.map((place) => ({ ...place, lineage: lineageOf(place.project_id, up) }));
    return (await decisionService.findAll()).filter((row) =>
      wheres.some((where) => applies(row, where, top)),
    );
  },

  /** The decisions that apply to a session's work, newest first. Null when nothing live answers to it. */
  async list(from: string): Promise<DecisionAnswer | null> {
    const session = await agentSessionService.resolveLive(from);
    if (!session) return null;
    const rows = await decisionsService.applying([
      { thread_id: session.thread_id, project_id: session.project_id },
    ]);
    if (rows.length === 0) return { ok: true, text: 'No recorded decision applies to this work.' };
    return { ok: true, text: rows.map(decisionLine).join('\n\n') };
  },
};
