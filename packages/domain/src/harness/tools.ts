import { mkdir, readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import type { ToolSpec } from './chat.js';

// What a native session can do. Deliberately small: it can read and write
// files inside its own folder and talk on the bus. It cannot run commands,
// because nothing yet stands between a local model and the machine it is on;
// that waits for approvals and containers.

/** The bus, as the harness sees it. The bridge supplies these, so the harness does not import it. */
export interface Bus {
  send(to: string, text: string): Promise<string>;
  report(text: string): Promise<string>;
  note(text: string): Promise<string>;
  sessions(): Promise<string>;
}

// PLACEHOLDER, not measured: the most text one read_file or list_dir hands the
// model, so a single large file cannot fill its context. Tune against the
// context sizes of the models in the catalogue.
const READ_LIMIT_CHARS = 60_000;

const text = (description: string) => ({ type: 'string', description });
const spec = (
  name: string,
  description: string,
  properties: Record<string, unknown>,
  required: string[],
): ToolSpec => ({
  type: 'function',
  function: { name, description, parameters: { type: 'object', properties, required } },
});

export const TOOLS: ToolSpec[] = [
  spec(
    'list_dir',
    'List the entries of a folder. Folders end with a slash.',
    { path: text('Folder, relative to the working folder. Use "." for the working folder.') },
    ['path'],
  ),
  spec('read_file', 'Read a text file.', { path: text('File, relative to the working folder.') }, [
    'path',
  ]),
  spec(
    'write_file',
    'Create a file or replace its whole contents.',
    {
      path: text('File, relative to the working folder.'),
      content: text('The full new contents.'),
    },
    ['path', 'content'],
  ),
  spec(
    'send_message',
    'Send a message to another session on the Mycroft bus.',
    { to: text('The session name, from list_sessions.'), text: text('What to say.') },
    ['to', 'text'],
  ),
  spec(
    'report_result',
    'Report the outcome of your task to Mycroft and the operator.',
    { text: text('What was done, and anything left undone.') },
    ['text'],
  ),
  spec(
    'note_progress',
    'Record in one line where your work stands, for the operator. Call it when you finish a piece of work or are about to stop.',
    { text: text('One line.') },
    ['text'],
  ),
  spec('list_sessions', 'List the sessions on the Mycroft bus.', {}, []),
];

/** Resolve a path the model gave to a real location inside the root, or refuse. */
async function inside(root: string, path: string, mustExist: boolean): Promise<string> {
  const base = await realpath(root);
  const wanted = resolve(base, path);
  // Symlinks are followed before the check, so a link cannot lead outside. A
  // file about to be created is checked by the folder it will sit in.
  let real: string;
  if (mustExist) real = await realpath(wanted);
  else {
    const anchor = await nearest(dirname(wanted));
    real = resolve(await realpath(anchor), relative(anchor, wanted));
  }
  const rel = relative(base, real);
  if (rel.startsWith('..') || isAbsolute(rel))
    throw new Error('That path is outside the working folder.');
  return real;
}

/** The closest folder at or above `path` that exists. */
async function nearest(path: string): Promise<string> {
  let current = path;
  for (;;) {
    try {
      await realpath(current);
      return current;
    } catch {
      const up = dirname(current);
      if (up === current) return current;
      current = up;
    }
  }
}

const str = (args: Record<string, unknown>, key: string) => {
  const value = args[key];
  if (typeof value !== 'string' || value.length === 0) throw new Error(`"${key}" is required.`);
  return value;
};

/** Run one tool call. Always returns text for the model; a failure is text too. */
export async function runTool(
  name: string,
  rawArguments: string,
  context: { root: string; bus: Bus },
): Promise<string> {
  try {
    const args = (rawArguments ? JSON.parse(rawArguments) : {}) as Record<string, unknown>;
    switch (name) {
      case 'list_dir': {
        const entries = await readdir(await inside(context.root, str(args, 'path'), true), {
          withFileTypes: true,
        });
        const listing = entries.map((e) => (e.isDirectory() ? `${e.name}/` : e.name)).join('\n');
        return listing.slice(0, READ_LIMIT_CHARS) || '(empty)';
      }
      case 'read_file': {
        const content = await readFile(await inside(context.root, str(args, 'path'), true), 'utf8');
        return content.length > READ_LIMIT_CHARS
          ? `${content.slice(0, READ_LIMIT_CHARS)}\n[cut: the file is ${content.length} characters long]`
          : content;
      }
      case 'write_file': {
        const target = await inside(context.root, str(args, 'path'), false);
        const content = typeof args['content'] === 'string' ? args['content'] : '';
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, content, 'utf8');
        return `Wrote ${content.length} characters.`;
      }
      case 'send_message':
        return await context.bus.send(str(args, 'to'), str(args, 'text'));
      case 'report_result':
        return await context.bus.report(str(args, 'text'));
      case 'note_progress':
        return await context.bus.note(str(args, 'text'));
      case 'list_sessions':
        return await context.bus.sessions();
      default:
        return `There is no tool called ${name}.`;
    }
  } catch (error) {
    return `Failed: ${error instanceof Error ? error.message : String(error)}`;
  }
}
