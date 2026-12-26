import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { fileKind, isReadable, pathsIn } from '@app/shared/thread/paths.js';
import type { FileOpened, OutputItem, ThreadCard } from '@app/shared/thread/threadConsole.js';
import { cn } from '../../lib/utils.js';
import { Markdown } from '../../ui/Markdown.js';
import { serverMessage, useNotification } from '../../ui/Toasts.js';
import { threadApi } from './thread.api.js';

// What a thread produced, shown so it can be looked at: pictures where they
// are mentioned, and a thread's results gathered beside it. A picture is
// fetched once and kept; nothing here is refetched when the console's own
// records change, because a file on disk is not one of them.

const FILES = ['files'] as const;

/** Open a file on the machine, or show it in the Finder, and say what happened. */
export function useOpenFile(threadId: number | null) {
  const { addNotification } = useNotification();
  const open = threadApi.openFile.useMutation();
  return (path: string, how: { reveal: boolean } = { reveal: false }) =>
    open.mutate(
      { body: { path, thread_id: threadId, reveal: how.reveal } },
      {
        onSuccess: (result) => {
          const answer = result.body as FileOpened;
          addNotification({ message: answer.message, type: answer.ok ? 'info' : 'error' });
        },
        onError: (error: unknown) =>
          addNotification({ message: serverMessage(error, 'Could not open it'), type: 'error' }),
      },
    );
}

/** A picture's address for an <img>, once it has been fetched; null while it has not, or when it cannot be shown. */
function usePicture(
  path: string,
  threadId: number | null,
): { src: string | null; failed: boolean } {
  const file = threadApi.file.useQuery({
    queryKey: [...FILES, threadId, path],
    queryData: { query: { path, ...(threadId === null ? {} : { thread_id: threadId }) } },
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  const body = file.data?.status === 200 ? file.data.body : null;
  return {
    src: body?.data && body.type ? `data:${body.type};base64,${body.data}` : null,
    failed: file.isError || (file.isSuccess && !body?.data),
  };
}

interface Shown {
  path: string;
  name: string;
  caption?: string;
}

/** One picture, small. Clicking opens it large; with ⌘ held it opens on the machine. */
function Tile({
  shown,
  threadId,
  onLarge,
  className,
}: {
  shown: Shown;
  threadId: number | null;
  onLarge: (shown: Shown) => void;
  className?: string;
}) {
  const { src, failed } = usePicture(shown.path, threadId);
  const openFile = useOpenFile(threadId);
  // A path that leads to no picture is left as the text it was.
  if (failed) return null;
  return (
    <button
      type="button"
      title={`${shown.path}\nClick to look at it; ⌘-click to open it; ⇧⌘-click to show it in the Finder`}
      onClick={(event) =>
        event.metaKey || event.ctrlKey
          ? openFile(shown.path, { reveal: event.shiftKey })
          : onLarge(shown)
      }
      className={cn(
        'group/tile flex flex-col overflow-hidden rounded-md border bg-background text-left hover:border-primary',
        className,
      )}
    >
      <span className="flex aspect-square w-full items-center justify-center bg-muted/40 p-1.5">
        {src ? (
          <img src={src} alt={shown.name} className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="text-[11px] text-muted-foreground">…</span>
        )}
      </span>
      <span className="truncate px-1.5 py-1 text-[11px] text-muted-foreground group-hover/tile:text-foreground">
        {shown.caption ?? shown.name}
      </span>
    </button>
  );
}

/** A picture large, over the console, with what can be done with it. */
function Large({
  shown,
  threadId,
  onClose,
}: {
  shown: Shown;
  threadId: number | null;
  onClose: () => void;
}) {
  const { src } = usePicture(shown.path, threadId);
  const openFile = useOpenFile(threadId);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={shown.name}
      className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-3 bg-background/90 p-6"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />
      <div className="relative flex max-h-[78vh] max-w-[80vw] items-center justify-center rounded-lg border bg-card p-4 shadow-lg">
        {src ? (
          <img src={src} alt={shown.name} className="max-h-[70vh] max-w-full object-contain" />
        ) : (
          <p className="p-8 text-sm text-muted-foreground">Loading…</p>
        )}
      </div>
      <div className="relative flex max-w-[80vw] flex-wrap items-center justify-center gap-3 text-xs">
        <span className="truncate font-medium">{shown.caption ?? shown.name}</span>
        <span className="truncate text-muted-foreground">{shown.path}</span>
        <button
          type="button"
          onClick={() => openFile(shown.path)}
          className="rounded border px-2 py-0.5 hover:bg-muted"
        >
          Open
        </button>
        <button
          type="button"
          onClick={() => openFile(shown.path, { reveal: true })}
          className="rounded border px-2 py-0.5 hover:bg-muted"
        >
          Show in Finder
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded border px-2 py-0.5 hover:bg-muted"
        >
          Close (Esc)
        </button>
      </div>
    </div>
  );
}

/** A document's words, over the console: markdown drawn as such, anything else as written. */
function Reading({
  item,
  threadId,
  onClose,
}: {
  item: OutputItem;
  threadId: number;
  onClose: () => void;
}) {
  const file = threadApi.file.useQuery({
    queryKey: [...FILES, threadId, item.path],
    queryData: { query: { path: item.path, thread_id: threadId } },
    staleTime: 15_000,
    retry: false,
  });
  const openFile = useOpenFile(threadId);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const text = file.data?.status === 200 ? file.data.body.text : null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.name}
      className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-3 bg-background/90 p-6"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />
      <div className="relative max-h-[78vh] w-full max-w-3xl overflow-y-auto overscroll-contain rounded-lg border bg-card p-5 text-sm shadow-lg">
        {file.isPending ? (
          <p className="text-muted-foreground">Reading…</p>
        ) : text === null ? (
          <p className="text-muted-foreground">
            It is too long to read here, or cannot be read as text. Open it in its own app.
          </p>
        ) : /\.md$/i.test(item.name) ? (
          <Markdown text={text} mode="markdown" />
        ) : (
          <pre className="whitespace-pre-wrap break-words font-mono text-xs">{text}</pre>
        )}
      </div>
      <div className="relative flex max-w-[80vw] flex-wrap items-center justify-center gap-3 text-xs">
        <span className="truncate font-medium">{item.name}</span>
        <span className="truncate text-muted-foreground">{item.path}</span>
        <button
          type="button"
          onClick={() => openFile(item.path)}
          className="rounded border px-2 py-0.5 hover:bg-muted"
        >
          Open
        </button>
        <button
          type="button"
          onClick={() => openFile(item.path, { reveal: true })}
          className="rounded border px-2 py-0.5 hover:bg-muted"
        >
          Show in Finder
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded border px-2 py-0.5 hover:bg-muted"
        >
          Close (Esc)
        </button>
      </div>
    </div>
  );
}

/**
 * The pictures named in something that was said, shown under it. Nothing at
 * all when it names none, or when none of them can be found.
 */
/** The pictures a piece of text names. */
export const picturesIn = (text: string): string[] =>
  pathsIn(text).filter((path) => fileKind(path) === 'image');

export function MediaStrip({
  text,
  threadId,
  only,
}: {
  text: string;
  threadId: number | null;
  /** Which of the pictures named are drawn here; all of them when absent. */
  only?: (path: string) => boolean;
}) {
  const pictures = useMemo(
    () => picturesIn(text).filter((path) => only?.(path) ?? true),
    [text, only],
  );
  const [large, setLarge] = useState<Shown | null>(null);
  if (pictures.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {pictures.map((path) => (
        <Tile
          key={path}
          shown={{ path, name: path.split('/').pop() ?? path }}
          threadId={threadId}
          onLarge={setLarge}
          className="w-24"
        />
      ))}
      {large ? <Large shown={large} threadId={threadId} onClose={() => setLarge(null)} /> : null}
    </div>
  );
}

const size = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : bytes >= 1024
      ? `${Math.round(bytes / 1024)} KB`
      : `${bytes} B`;

/** A file that is not shown as a picture: its name, where it is, and the two things to do with it. */
function FileRow({
  item,
  threadId,
  onRead,
}: {
  item: OutputItem;
  threadId: number;
  /** Given for a document that can be read in place: a plain click reads it here. */
  onRead?: (item: OutputItem) => void;
}) {
  const openFile = useOpenFile(threadId);
  const readable = onRead !== undefined && isReadable(item.path);
  return (
    <li className="group/file flex items-baseline gap-2">
      <button
        type="button"
        title={
          readable
            ? `${item.path}\nClick to read it here; ⌘-click to open it; ⇧⌘-click to show it in the Finder`
            : `${item.path}\nClick to open it; ⇧-click to show it in the Finder`
        }
        onClick={(event) =>
          readable && !(event.metaKey || event.ctrlKey)
            ? onRead(item)
            : openFile(item.path, { reveal: event.shiftKey })
        }
        className="min-w-0 flex-1 truncate text-left hover:text-primary hover:underline"
      >
        {item.name}
        {item.folder ? <span className="text-muted-foreground"> · {item.folder}</span> : null}
      </button>
      <span className="shrink-0 text-[11px] text-muted-foreground">{size(item.size)}</span>
      <button
        type="button"
        title="Show it in the Finder"
        onClick={() => openFile(item.path, { reveal: true })}
        className="shrink-0 text-[11px] text-muted-foreground opacity-0 hover:text-primary focus:opacity-100 group-hover/file:opacity-100"
      >
        show
      </button>
    </li>
  );
}

// How many of the plainer files are listed before the rest fold away. A
// display choice: the panel is narrow and the pictures and pages come first.
const OTHERS_SHOWN = 6;

/**
 * What a thread and the threads under it produced, in the panel beside it:
 * pictures to look at, then pages and documents to open, then the rest. It is
 * read from what each thread's branch added or changed, so it is there
 * whether or not a session thought to say so.
 */
/** What a thread and those under it made, asked again when its state changes: that is when its work moves. */
function useOutputs(thread: ThreadCard) {
  return threadApi.outputs.useQuery({
    queryKey: ['outputs', thread.id, thread.state],
    queryData: { query: { thread_id: thread.id } },
    staleTime: 15_000,
  });
}

/**
 * Beside the Output tab's name: a mark when there is a published page to look
 * at, so a page is never only a link somewhere in the history.
 */
/** "see its 2 outputs", opening the Output tab; nothing when it has made none. */
export function OutputLink({ thread }: { thread: ThreadCard }) {
  const outputs = useOutputs(thread);
  const count =
    outputs.data?.status === 200
      ? outputs.data.body.pages.length + outputs.data.body.items.length
      : 0;
  if (count === 0) return null;
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event('mycroft:show-output'))}
      className="shrink-0 text-primary underline hover:text-foreground"
    >
      see its {count === 1 ? 'output' : `${count} outputs`}
    </button>
  );
}

export function OutputMark({ thread }: { thread: ThreadCard }) {
  const outputs = useOutputs(thread);
  const pages = outputs.data?.status === 200 ? outputs.data.body.pages.length : 0;
  if (pages === 0) return null;
  return (
    <span
      title={`${pages} published ${pages === 1 ? 'page' : 'pages'} to look at`}
      className="ml-1 rounded-full bg-primary px-1.5 text-[10px] text-primary-foreground"
    >
      ↗ {pages}
    </span>
  );
}

export function ResultsPanel({
  thread,
  whenEmpty = null,
}: {
  thread: ThreadCard;
  /** What to show when the thread has made no files. */
  whenEmpty?: ReactNode;
}) {
  const outputs = useOutputs(thread);
  const [large, setLarge] = useState<Shown | null>(null);
  const [all, setAll] = useState(false);
  const [reading, setReading] = useState<OutputItem | null>(null);
  const items = outputs.data?.status === 200 ? outputs.data.body.items : [];
  const published = outputs.data?.status === 200 ? outputs.data.body.pages : [];
  const more = outputs.data?.status === 200 ? outputs.data.body.more : 0;
  if (items.length === 0 && published.length === 0)
    return outputs.isPending ? (
      <p className="text-muted-foreground">Reading what it made…</p>
    ) : outputs.isError ? (
      <p className="text-warning">
        What it made could not be read. Try refresh, or reload the page.
      </p>
    ) : (
      whenEmpty
    );

  const of = (kind: OutputItem['kind']) => items.filter((item) => item.kind === kind);
  const pictures = of('image');
  // Pictures in one folder belong together ("opus", "fable"): they are shown under its name.
  const groups = new Map<string, OutputItem[]>();
  for (const item of pictures) {
    const key = item.folder.split('/').pop() ?? '';
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const pages = of('page');
  const documents = of('document');
  const videos = of('video');
  const others = of('other');
  const fromBelow = new Set(items.filter((item) => !item.own).map((item) => item.thread));
  const heading = 'text-[11px] uppercase tracking-wide text-muted-foreground';

  return (
    <section aria-label="Results" className="space-y-3">
      <header className="flex items-baseline gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-wide text-primary">Results</h3>
        <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
          {items.length + more} files
          {published.length > 0 ? ` · ${published.length} published` : ''}
          {fromBelow.size > 0 ? ` · from ${[...fromBelow].join(', ')}` : ''}
        </span>
        <button
          type="button"
          title="Read the folders again"
          onClick={() => void outputs.refetch()}
          className="shrink-0 text-[11px] text-muted-foreground hover:text-primary"
        >
          refresh
        </button>
      </header>

      {published.length > 0 ? (
        <div>
          <p className={heading}>Published pages · {published.length}</p>
          <ul className="mt-1 space-y-1">
            {published.map((page, at) => (
              <li key={page.url}>
                <a
                  href={page.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  title={`${page.url}\nOpens in a new tab`}
                  className={cn(
                    'flex items-baseline gap-2 rounded-md border px-2 py-1 hover:border-primary',
                    at === 0 ? 'border-primary/60 bg-primary/5' : '',
                  )}
                >
                  <span className="text-primary">↗</span>
                  <span className="min-w-0 flex-1 truncate">
                    {at === 0 ? 'Latest page' : 'Page'}
                    <span className="text-muted-foreground"> · {page.thread}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-muted-foreground">
                    {new Date(page.at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {pages.length > 0 ? (
        <div>
          <p className={heading}>Pages to open</p>
          <ul className="mt-1 space-y-0.5">
            {pages.map((item) => (
              <FileRow key={item.path} item={item} threadId={thread.id} />
            ))}
          </ul>
        </div>
      ) : null}

      {[...groups].map(([folder, list]) => (
        <div key={folder}>
          <p className={heading}>
            Pictures{folder ? ` · ${folder}` : ''} · {list.length}
          </p>
          <div className="mt-1 grid grid-cols-3 gap-1.5">
            {list.map((item) => (
              <Tile
                key={item.path}
                shown={{
                  path: item.path,
                  name: item.name,
                  caption: `${item.name.replace(/\.[a-z0-9]+$/i, '')}${item.earlier > 0 ? ` · latest of ${item.earlier + 1}` : ''}`,
                }}
                threadId={thread.id}
                onLarge={setLarge}
              />
            ))}
          </div>
        </div>
      ))}

      {videos.length > 0 ? (
        <div>
          <p className={heading}>Video · {videos.length}</p>
          <ul className="mt-1 space-y-0.5">
            {videos.map((item) => (
              <FileRow key={item.path} item={item} threadId={thread.id} />
            ))}
          </ul>
        </div>
      ) : null}

      {documents.length > 0 ? (
        <div>
          <p className={heading}>Documents · {documents.length}</p>
          <ul className="mt-1 space-y-0.5">
            {documents.map((item) => (
              <FileRow key={item.path} item={item} threadId={thread.id} onRead={setReading} />
            ))}
          </ul>
        </div>
      ) : null}

      {others.length > 0 ? (
        <div>
          <p className={heading}>Other files · {others.length}</p>
          <ul className="mt-1 space-y-0.5">
            {(all ? others : others.slice(0, OTHERS_SHOWN)).map((item) => (
              <FileRow key={item.path} item={item} threadId={thread.id} />
            ))}
          </ul>
          {others.length > OTHERS_SHOWN ? (
            <button
              type="button"
              onClick={() => setAll((was) => !was)}
              className="mt-1 text-[11px] text-muted-foreground hover:text-primary"
            >
              {all ? 'show fewer' : `${others.length - OTHERS_SHOWN} more`}
            </button>
          ) : null}
        </div>
      ) : null}
      {more > 0 ? (
        <p className="text-[11px] text-muted-foreground">And {more} more not listed.</p>
      ) : null}
      {large ? <Large shown={large} threadId={thread.id} onClose={() => setLarge(null)} /> : null}
      {reading ? (
        <Reading item={reading} threadId={thread.id} onClose={() => setReading(null)} />
      ) : null}
    </section>
  );
}
