import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { homedir, platform } from 'node:os';
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { fileKind, imageType, isReadable } from '@app/shared/thread/paths.js';
import type { FileOpened, FileView, ThreadOutputs } from '@app/shared/thread/threadConsole.js';
import { threadService } from '../thread/thread.service.js';
import { threadWorktreeService } from '../threadWorktree/threadWorktree.service.js';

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
 */
async function find(path: string, threadId: number | null): Promise<string | null> {
  const given = expand(path.trim());
  if (isAbsolute(given)) return existsSync(given) ? resolve(given) : null;
  if (threadId === null) return null;
  for (const { tree } of await treesOf(threadId)) {
    const candidate = resolve(tree, given);
    if (within(tree, candidate) && existsSync(candidate)) return candidate;
  }
  return null;
}

async function git(cwd: string, ...args: string[]): Promise<string> {
  try {
    return (await run('git', ['-C', cwd, ...args], { timeout: 15_000, maxBuffer: 8 * 1024 * 1024 }))
      .stdout;
  } catch {
    return '';
  }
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
      const committed = (await git(tree, 'diff', '--name-only', '--diff-filter=d', baseSha, 'HEAD'))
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
        });
      }
    }
    items.sort((a, b) => b.changedAt.getTime() - a.changedAt.getTime());
    return { items: items.slice(0, LISTED), more: Math.max(0, items.length - LISTED) };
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
