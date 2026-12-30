import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { homedir, platform } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { fileKind, imageType, isReadable, pagesIn, pathsIn } from '@app/shared/thread/paths.js';
import type { PacketDetails } from '@app/shared/resultPacket/resultPacket.schemas.js';
import type { FileOpened, FileView, ThreadOutputs } from '@app/shared/thread/threadConsole.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { busMessageService } from '../busMessage/busMessage.service.js';
import { coreTurnService } from '../coreTurn/coreTurn.service.js';
import { resultPacketService } from '../resultPacket/resultPacket.service.js';
import { sessionEventService } from '../sessionEvent/sessionEvent.service.js';
import { threadService } from '../thread/thread.service.js';
import { threadWorktreeService } from '../threadWorktree/threadWorktree.service.js';
import { workItemService } from '../workItem/workItem.service.js';
import { workspaceRoot } from './workspace.js';

// What a thread produced, and getting at a file it names. The console shows
// pictures where they are mentioned, lists a thread's results beside it, and
// opens a file on the machine when its path is clicked.
//
// All of this reads the machine the server runs on, which today is also the
// machine the operator sits at. A thread on another node will need its node to
// answer these; opening a file "here" only means something on this machine.

const run = promisify(execFile);

// DISPLAY LIMITS, not measured figures. A picture larger than this is not sent
// to the browser for a preview (it is still listed and can be opened), and a
// thread's results list stops at this many files.
const PREVIEW_BYTES = 8 * 1024 * 1024;
const LISTED = 300;
// A document longer than this is not sent to be read in place; it is opened in its own app.
const READ_BYTES = 512 * 1024;

const expand = (path: string) => (path.startsWith('~') ? join(homedir(), path.slice(1)) : path);

/** Whether `path` is `root` or inside it. */
const within = (root: string, path: string) => {
  const rel = relative(root, path);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
};

/** The thread and every thread under it, to any depth. */
async function family(threadId: number): Promise<number[]> {
  const ids = [threadId];
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    if (id === undefined) break;
    for (const child of await threadService.findChildren(id))
      if (!ids.includes(child.id)) ids.push(child.id);
  }
  return ids;
}

async function treesOf(threadId: number) {
  const trees: { thread_id: number; tree: string; baseSha: string }[] = [];
  for (const id of await family(threadId))
    for (const row of await threadWorktreeService.findForThread(id))
      trees.push({ thread_id: id, tree: row.tree, baseSha: row.baseSha });
  return trees;
}

/**
 * The file a path means. One from the disk's root or the home folder is
 * itself; a relative one is looked for in the folders of the thread it was
 * said in and of the threads under it, since a thread mostly names files the
 * way its session saw them. Null when nothing is there.
 *
 * Where several of those folders have a file at that path, the newest is the
 * one meant: threads that carry a design forward each have their own copy, and
 * the earliest is the oldest version. Taking the first folder found showed an
 * icon two versions out of date as the final one (thread 168, 2026-12-20).
 */
async function find(path: string, threadId: number | null): Promise<string | null> {
  const given = expand(path.trim());
  if (isAbsolute(given)) return existsSync(given) ? resolve(given) : null;
  if (threadId === null) return null;
  let newest: { path: string; at: number } | null = null;
  for (const { tree } of await treesOf(threadId)) {
    const candidate = resolve(tree, given);
    if (!within(tree, candidate)) continue;
    const info = await stat(candidate).catch(() => null);
    if (info && (newest === null || info.mtimeMs > newest.at))
      newest = { path: candidate, at: info.mtimeMs };
  }
  return newest?.path ?? null;
}

async function git(cwd: string, ...args: string[]): Promise<string> {
  try {
    return (await run('git', ['-C', cwd, ...args], { timeout: 15_000, maxBuffer: 8 * 1024 * 1024 }))
      .stdout;
  } catch {
    return '';
  }
}

/**
 * The commit a branch's own changes are counted from. Where the branch
 * started is right until its base branch is merged into it: from then on
 * everything the base brought in, the work of other threads, showed as this
 * thread's output (thread 342, 2026-12-30: 552 files listed, 467 of them
 * from main, with thread 335's Lemoji pictures first). The point where the
 * branch last met its base branch leaves those out. A branch wholly in its
 * base (merged, nothing since) has no such point short of its own head, and
 * keeps where it started, so what it made is still listed.
 */
async function ownSince(tree: string, baseSha: string): Promise<string> {
  const base =
    (await git(tree, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD')).trim() ||
    'origin/main';
  const met = (await git(tree, 'merge-base', 'HEAD', base)).trim();
  const head = (await git(tree, 'rev-parse', 'HEAD')).trim();
  return met && met !== head ? met : baseSha;
}

// DISPLAY LIMIT, not a measured figure: how many of each session's latest
// messages are read for the addresses of pages it published.
const MESSAGES_READ = 200;

/**
 * The pages the threads published, read from what their sessions said: their
 * closing words at the end of each turn, and the results they reported. Most
 * recently named first.
 */
async function pagesOf(threadId: number, titles: Map<number, string>) {
  const found = new Map<string, ThreadOutputs['pages'][number]>();
  const ids = await family(threadId);
  for (const session of await agentSessionService.findForThreads(ids)) {
    if (session.thread_id === null) continue;
    const thread_id = session.thread_id;
    if (!titles.has(thread_id))
      titles.set(
        thread_id,
        (await threadService.findById(thread_id))?.title ?? `thread ${thread_id}`,
      );
    const said: { text: string; at: Date }[] = [];
    for (const event of await sessionEventService.findOfTypeForSession(session.id, 'hook.Stop')) {
      const text = (event.payload as Record<string, unknown> | null)?.['last_assistant_message'];
      if (typeof text === 'string') said.push({ text, at: event.createdAt });
    }
    for (const message of await busMessageService.findLatestForSession(session.id, MESSAGES_READ))
      if (message.fromSession_id === session.id)
        said.push({ text: message.body, at: message.createdAt });
    for (const { text, at } of said)
      for (const url of pagesIn(text)) {
        const was = found.get(url);
        if (!was || was.at < at)
          found.set(url, { url, thread_id, thread: titles.get(thread_id) ?? '', at });
      }
  }
  return [...found.values()].sort((a, b) => b.at.getTime() - a.at.getTime());
}

// DISPLAY LIMITS, not measured figures: how deep a work item's folder is
// read for what its worker made, how many files are taken from one folder,
// and how many of the core's latest turns are read for the files they name.
const FOLDER_DEPTH = 4;
const FOLDER_FILES = 200;
const TURNS_READ = 200;
// Folders that hold tools and caches, never results.
const NOT_RESULTS = new Set(['node_modules', '.git', '.claude', '.venv', 'dist', '.cache']);

/** The files in a plain folder, to a depth. A repo brought into it is left out: git reads those. */
async function filesIn(folder: string, depth = 0, found: string[] = []): Promise<string[]> {
  for (const entry of await readdir(folder, { withFileTypes: true }).catch(() => [])) {
    if (found.length >= FOLDER_FILES) break;
    const path = join(folder, entry.name);
    if (entry.isFile() && !entry.name.startsWith('.')) found.push(path);
    else if (
      entry.isDirectory() &&
      depth < FOLDER_DEPTH &&
      !entry.name.startsWith('.') &&
      !NOT_RESULTS.has(entry.name) &&
      !existsSync(join(path, '.git'))
    )
      await filesIn(path, depth + 1, found);
  }
  return found;
}

/**
 * What the work of a thread Mycroft's core speaks for produced, beyond what
 * git shows: the files in the folders its pieces of work were done in (a
 * worker asked to make a file makes it there, often with no repo at all), and
 * the files named in what the pieces reported and in what the core said of
 * them. A file a worker was asked to produce is a result, wherever it is.
 * Each is listed once, under the piece of work it came from.
 */
async function coreFiles(
  threadId: number,
): Promise<{ path: string; root: string; thread_id: number; thread: string; own: boolean }[]> {
  const thread = await threadService.findById(threadId);
  if (!thread?.core) return [];
  const out = new Map<
    string,
    { path: string; root: string; thread_id: number; thread: string; own: boolean }
  >();
  const add = (path: string, root: string, thread_id: number, title: string) => {
    if (!out.has(path))
      out.set(path, { path, root, thread_id, thread: title, own: thread_id === threadId });
  };
  const named = (text: string | null | undefined): string[] =>
    text
      ? pathsIn(text)
          .map((p) => expand(p.trim()))
          .filter((p) => isAbsolute(p))
          .map((p) => resolve(p))
      : [];
  const items = (await workItemService.findForThread(threadId)).filter(
    (i) => i.workThread_id !== null,
  );
  for (const item of items) {
    const folder = join(workspaceRoot(), `t${item.workThread_id}`);
    for (const path of await filesIn(folder))
      add(path, folder, item.workThread_id as number, item.title);
  }
  const titleOf = new Map(items.map((i) => [i.workThread_id as number, i.title]));
  for (const packet of await resultPacketService.findForThreads([...titleOf.keys()])) {
    const details = (packet.details ?? {}) as PacketDetails;
    const texts = [
      packet.summary,
      packet.body,
      ...(details.outputs ?? []).map((o) => o.at),
      ...(details.changes ?? []),
    ];
    for (const text of texts)
      for (const path of named(text))
        add(path, dirname(path), packet.thread_id, titleOf.get(packet.thread_id) ?? '');
  }
  // Pieces work in the thread's own folder, which they share. What is in it
  // that no piece's report named is listed under the thread itself.
  const shared = join(workspaceRoot(), `t${threadId}`);
  for (const path of await filesIn(shared)) add(path, shared, threadId, thread.title);
  for (const turn of await coreTurnService.latestForThread(threadId, TURNS_READ))
    for (const path of named(turn.reply)) add(path, dirname(path), threadId, thread.title);
  return [...out.values()];
}

export const outputsService = {
  /**
   * What a thread and the threads under it produced: every file their
   * branches add or change against where they started, committed or not,
   * newest first. Read from git in each thread's folder.
   */
  async forThread(threadId: number): Promise<ThreadOutputs> {
    const titles = new Map<number, string>();
    const items: ThreadOutputs['items'] = [];
    for (const { thread_id, tree, baseSha } of await treesOf(threadId)) {
      if (!existsSync(tree)) continue;
      const committed = (
        await git(
          tree,
          'diff',
          '--name-only',
          '--diff-filter=d',
          await ownSince(tree, baseSha),
          'HEAD',
        )
      )
        .split('\n')
        .filter(Boolean);
      // Changed or new and not yet committed: "XY name", or "XY old -> new".
      const loose = (await git(tree, 'status', '--porcelain', '--untracked-files=all'))
        .split('\n')
        .filter((line) => line.length > 3 && !line.startsWith(' D') && !line.startsWith('D '))
        .map((line) => line.slice(3).split(' -> ').pop() ?? '')
        .map((name) => name.replace(/^"|"$/g, ''))
        .filter(Boolean);
      if (!titles.has(thread_id))
        titles.set(
          thread_id,
          (await threadService.findById(thread_id))?.title ?? `thread ${thread_id}`,
        );
      for (const rel of new Set([...committed, ...loose])) {
        const path = join(tree, rel);
        const info = await stat(path).catch(() => null);
        if (!info?.isFile()) continue;
        items.push({
          path,
          name: basename(rel),
          // The folder it sits in, inside the repo: what tells two files of one name apart.
          folder: rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '',
          kind: fileKind(rel),
          size: info.size,
          changedAt: info.mtime,
          thread_id,
          thread: titles.get(thread_id) ?? '',
          own: thread_id === threadId,
          earlier: 0,
        });
      }
    }
    // A thread the core speaks for: what its pieces of work made in their own
    // folders, and the files their results and the core's replies name.
    const plain = new Set<string>();
    const listedAlready = new Set(items.map((i) => i.path));
    for (const file of await coreFiles(threadId)) {
      if (listedAlready.has(file.path)) continue;
      const info = await stat(file.path).catch(() => null);
      if (!info?.isFile()) continue;
      const rel = relative(file.root, file.path);
      plain.add(file.path);
      items.push({
        path: file.path,
        name: basename(file.path),
        folder: rel.includes(sep) ? rel.slice(0, rel.lastIndexOf(sep)) : '',
        kind: fileKind(file.path),
        size: info.size,
        changedAt: info.mtime,
        thread_id: file.thread_id,
        thread: file.thread,
        own: file.own,
        earlier: 0,
      });
    }
    items.sort((a, b) => b.changedAt.getTime() - a.changedAt.getTime());
    // One file carried forward through several threads is one result: the
    // newest copy is listed, and how many older ones there are. Files made
    // outside a repo are each their own: two pieces of work may each make a
    // file of one name.
    const newest = new Map<string, ThreadOutputs['items'][number]>();
    for (const item of items) {
      const key = plain.has(item.path) ? item.path : `${item.folder}/${item.name}`;
      const kept = newest.get(key);
      if (kept) kept.earlier += 1;
      else newest.set(key, item);
    }
    const listed = [...newest.values()];
    return {
      pages: await pagesOf(threadId, titles),
      items: listed.slice(0, LISTED),
      more: Math.max(0, listed.length - LISTED),
    };
  },

  /**
   * A file for the console to show. Only a picture is sent, only from the
   * operator's home folder or the temporary folder, and only up to a size;
   * for anything else the answer says what it is and leaves `data` empty.
   * Null when the path leads nowhere.
   */
  async file(path: string, threadId: number | null): Promise<FileView | null> {
    const found = await find(path, threadId);
    if (!found) return null;
    const info = await stat(found).catch(() => null);
    if (!info) return null;
    const type = imageType(found);
    const allowed = [homedir(), '/tmp', '/private/tmp', '/private/var/folders'].some((root) =>
      within(root, found),
    );
    const shown = info.isFile() && type !== null && allowed && info.size <= PREVIEW_BYTES;
    const read = info.isFile() && isReadable(found) && allowed && info.size <= READ_BYTES;
    return {
      path: found,
      name: basename(found),
      kind: info.isDirectory() ? 'other' : fileKind(found),
      folder: info.isDirectory(),
      size: info.size,
      type: shown ? type : null,
      data: shown ? (await readFile(found)).toString('base64') : null,
      text: read ? await readFile(found, 'utf8') : null,
    };
  },

  /**
   * Open a file or folder on this machine, as clicking it in the Finder
   * would, or show it in the Finder (`reveal`). A file that is not a picture,
   * a video, a document or a page is only ever shown in the Finder, never
   * opened: opening can run it, and the path came out of what a session said.
   */
  async open(path: string, threadId: number | null, reveal: boolean): Promise<FileOpened> {
    const found = await find(path, threadId);
    if (!found) return { ok: false, message: `Nothing is at ${path} on this machine.` };
    if (platform() !== 'darwin')
      return { ok: false, message: 'Opening a file is only built for a Mac so far.' };
    const info = await stat(found).catch(() => null);
    const safe = info?.isDirectory() || fileKind(found) !== 'other';
    const showOnly = reveal || !safe;
    try {
      await run('open', showOnly ? ['-R', found] : [found], { timeout: 10_000 });
    } catch (error) {
      return {
        ok: false,
        message: `Could not open it: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
    const name = found.split(sep).pop() ?? found;
    return {
      ok: true,
      message: showOnly ? `Shown in the Finder: ${name}` : `Opened ${name}`,
    };
  },
};
