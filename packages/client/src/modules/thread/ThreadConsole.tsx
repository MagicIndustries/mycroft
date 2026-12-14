import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type {
  ThreadCard,
  ThreadSaid,
  ThreadTranscript,
  TranscriptItem,
} from '@app/shared/thread/threadConsole.js';
import { threadCapabilities as caps } from '@app/shared/thread/thread.capabilities.js';
import { TextareaField } from '../../form/TextareaField.js';
import { cn } from '../../lib/utils.js';
import { useLiveInvalidate } from '../../ui/useLiveInvalidate.js';
import { elapsed, useNow } from '../agentSession/sessionDisplay.js';
import { useCan } from '../auth/Guarded.js';
import {
  MAX_PANES,
  STATE_LABEL,
  caretAtEdge,
  completeName,
  handle,
  orderThreads,
  step,
  targetOf,
} from './consoleModel.js';
import { threadApi } from './thread.api.js';

// The console: every thread on the left, what was said in the middle, and one
// prompt line at the bottom that is always where the operator is typing.
//
// With one thread selected the prompt and its history belong to that thread.
// With none, or several, it is the general line to Mycroft: a plain line starts
// a new thread, and @name sends to one without leaving the keyboard. Nothing
// here is kept in the page: threads, history and state are the server's, the
// selection is in the address, and an unsent line is kept per thread in this
// browser so a reload loses nothing.

const KEY = ['threads'] as const;
const KEYS = [[...KEY]];
const EVENTS = ['agentSession.changed', 'thread.changed'];

const draftKey = (target: number | null) => `mycroft.console.draft.${target ?? 'general'}`;
function readDraft(target: number | null): string {
  try {
    return localStorage.getItem(draftKey(target)) ?? '';
  } catch {
    return '';
  }
}
function writeDraft(target: number | null, text: string): void {
  try {
    if (text === '') localStorage.removeItem(draftKey(target));
    else localStorage.setItem(draftKey(target), text);
  } catch {
    // An unsent line that cannot be kept is still in the box.
  }
}

const GLYPH: Record<ThreadCard['state'], { shape: string; tone: string }> = {
  needs_you: { shape: '!', tone: 'text-warning' },
  running: { shape: '●', tone: 'text-success' },
  idle: { shape: '○', tone: 'text-muted-foreground' },
  unstarted: { shape: '·', tone: 'text-muted-foreground' },
  stale: { shape: '◌', tone: 'text-muted-foreground' },
  done: { shape: '✓', tone: 'text-muted-foreground' },
};

const HELP: [string, string][] = [
  ['text', 'a prompt: for the thread in focus, or a new thread'],
  ['/new text', 'a new thread, even with one in focus'],
  ['/note text', 'filed; nothing is started'],
  ['/later text', 'queued; /go sends it on'],
  ['@name text', 'send to a thread by a word of its title'],
  ['@name', 'focus that thread (Tab completes)'],
  ['/title text', 'rename the thread'],
  ['/project name', 'say which project it works in'],
  ['/done  /reopen', 'close the thread, or open it again'],
  ['Alt ↑ ↓', 'move through the threads'],
  ['Alt Shift ↑ ↓', 'open another thread beside this one'],
  ['Esc', 'back to the general line'],
  ['↑ ↓', 'earlier lines typed here'],
  ['Shift Enter', 'a new line in the prompt'],
];

function Rail({
  threads,
  selection,
  now,
  onPick,
}: {
  threads: ThreadCard[];
  selection: number[];
  now: Date;
  onPick: (id: number, add: boolean) => void;
}) {
  let last: ThreadCard['state'] | null = null;
  return (
    <nav
      aria-label="Threads"
      className="hidden w-72 shrink-0 overflow-y-auto border-r bg-card md:block"
    >
      {threads.length === 0 ? (
        <p className="p-3 text-xs text-muted-foreground">
          No threads yet. Type what you want done and press Enter.
        </p>
      ) : null}
      <ul>
        {threads.map((thread) => {
          const heading = thread.state !== last;
          last = thread.state;
          const picked = selection.includes(thread.id);
          const busy = thread.workers.filter((w) => w.state === 'working');
          return (
            <li key={thread.id}>
              {heading ? (
                <p className="px-3 pb-1 pt-3 text-[11px] uppercase tracking-wide text-muted-foreground">
                  {STATE_LABEL[thread.state]}
                </p>
              ) : null}
              <button
                type="button"
                aria-current={picked}
                onClick={(event) => onPick(thread.id, event.metaKey || event.ctrlKey)}
                className={cn(
                  'block w-full border-l-2 px-3 py-1.5 text-left hover:bg-accent/50',
                  picked ? 'border-primary bg-accent' : 'border-transparent',
                )}
              >
                <span className="flex items-baseline gap-2">
                  <span aria-hidden="true" className={GLYPH[thread.state].tone}>
                    {GLYPH[thread.state].shape}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{thread.title}</span>
                  <span className="shrink-0 text-[11px] text-muted-foreground">
                    {elapsed(thread.activeAt, now)}
                  </span>
                </span>
                <span className="block truncate pl-5 text-[11px] text-muted-foreground">
                  {thread.blocked ??
                    thread.needs[0]?.reason ??
                    busy[0]?.line ??
                    thread.project ??
                    'no project yet'}
                  {busy.length > 1 ? ` (+${busy.length - 1})` : ''}
                  {thread.queued > 0 ? ` · ${thread.queued} queued` : ''}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Line({ item, general }: { item: TranscriptItem; general: boolean }) {
  const time = new Date(item.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (item.kind === 'lifecycle')
    return (
      <li className="py-0.5 text-[11px] text-muted-foreground">
        — {item.text} · {time}
      </li>
    );
  if (item.kind === 'prompt' || item.kind === 'note' || item.kind === 'later') {
    const mark = item.kind === 'prompt' ? '›' : item.kind === 'note' ? '#' : '~';
    const label = item.kind === 'note' ? 'note' : item.kind === 'later' ? 'queued' : null;
    return (
      <li className="flex gap-2 pt-3">
        <span aria-hidden="true" className="text-primary">
          {mark}
        </span>
        <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-primary">
          {label ? (
            <span className="mr-2 text-[11px] uppercase text-muted-foreground">{label}</span>
          ) : null}
          {item.text}
          {general && item.who ? (
            <span className="ml-2 text-[11px] text-muted-foreground">→ {item.who}</span>
          ) : null}
        </p>
        <span className="shrink-0 text-[11px] text-muted-foreground">{time}</span>
      </li>
    );
  }
  if (item.kind === 'mycroft')
    return <li className="pl-4 text-xs text-muted-foreground">↳ {item.text}</li>;
  const who =
    item.kind === 'sent'
      ? `to ${item.who ?? 'mycroft'}`
      : item.kind === 'received'
        ? `from ${item.who ?? 'mycroft'}`
        : item.kind === 'report'
          ? `${item.who ?? 'session'} reported`
          : (item.who ?? 'session');
  return (
    <li className="pt-2">
      <p className="text-[11px] text-muted-foreground">
        {who} · {time}
      </p>
      <p className="whitespace-pre-wrap break-words">{item.text}</p>
    </li>
  );
}

function Pane({ threadId, now }: { threadId: number | null; now: Date }) {
  const transcript = threadApi.transcript.useQuery({
    queryKey: [...KEY, 'transcript', threadId ?? 'general'],
    queryData: { query: threadId === null ? {} : { thread_id: threadId } },
  });
  const body = transcript.data?.status === 200 ? (transcript.data.body as ThreadTranscript) : null;
  const end = useRef<HTMLDivElement>(null);
  const count = body?.items.length ?? 0;
  useEffect(() => {
    if (count > 0) end.current?.scrollIntoView({ block: 'end' });
  }, [count]);

  const thread = body?.thread ?? null;
  return (
    <section className="flex min-w-0 flex-1 flex-col border-r last:border-r-0">
      <header className="border-b px-4 py-2">
        <div className="flex items-baseline gap-3">
          <h2 className="min-w-0 flex-1 truncate font-semibold">
            {threadId === null ? 'Mycroft' : (thread?.title ?? '…')}
          </h2>
          {thread ? (
            <span className={cn('shrink-0 text-xs', GLYPH[thread.state].tone)}>
              <span aria-hidden="true">{GLYPH[thread.state].shape}</span>{' '}
              {STATE_LABEL[thread.state]}
            </span>
          ) : null}
        </div>
        <p className="truncate text-xs text-muted-foreground">
          {threadId === null
            ? 'the general line'
            : thread
              ? `${thread.project ?? 'no project yet'} · @${handle(thread.title)} · active ${elapsed(thread.activeAt, now)} ago`
              : ' '}
        </p>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">
        {transcript.isPending ? (
          <p className="pt-3 text-xs text-muted-foreground">Loading…</p>
        ) : body === null ? (
          <p className="pt-3 text-xs text-muted-foreground">
            This could not be loaded. The thread may no longer exist.
          </p>
        ) : count === 0 ? (
          <p className="pt-3 text-xs text-muted-foreground">
            {threadId === null
              ? 'Nothing typed here yet. A plain line starts a new thread; /note files a thought.'
              : 'Nothing has been said in this thread yet.'}
          </p>
        ) : (
          <ol>
            {body.items.map((item) => (
              <Line key={item.key} item={item} general={threadId === null} />
            ))}
          </ol>
        )}
        <div ref={end} />
      </div>
    </section>
  );
}

function Context({ thread }: { thread: ThreadCard | null }) {
  return (
    <aside className="hidden w-72 shrink-0 overflow-y-auto border-l bg-card p-3 text-xs lg:block">
      {thread ? (
        <div className="mb-4 space-y-3">
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Project</p>
            <p>{thread.project ?? 'None yet: say /project and a name'}</p>
          </div>
          {thread.blocked ? (
            <div>
              <p className="text-[11px] uppercase tracking-wide text-warning">Waiting on you</p>
              <p>{thread.blocked}</p>
            </div>
          ) : null}
          {thread.needs.length > 0 ? (
            <div>
              <p className="text-[11px] uppercase tracking-wide text-warning">Needs you</p>
              <ul className="space-y-1">
                {thread.needs.map((need) => (
                  <li key={need.key}>
                    {need.reason}
                    {need.detail ? (
                      <span className="block text-muted-foreground">{need.detail}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
              <Link to="/sessions" className="underline">
                Answer on the board
              </Link>
            </div>
          ) : null}
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Sessions</p>
            {thread.workers.length === 0 ? (
              <p className="text-muted-foreground">None yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {thread.workers.map((worker) => (
                  <li key={worker.session_id}>
                    <Link to={`/sessions/${worker.session_id}`} className="underline">
                      {worker.title}
                    </Link>{' '}
                    <span className="text-muted-foreground">
                      {worker.state}
                      {worker.model ? ` · ${worker.model}` : ''}
                    </span>
                    {worker.line ? <span className="block">{worker.line}</span> : null}
                    <span className="block break-all text-muted-foreground">{worker.cwd}</span>
                    {worker.needsNote ? (
                      <span className="block text-warning">{worker.needsNote}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {thread.queued > 0 ? (
            <p>
              {thread.queued} queued.{' '}
              <span className="text-muted-foreground">/go sends the oldest.</span>
            </p>
          ) : null}
        </div>
      ) : null}
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Keys</p>
      <dl className="mt-1 space-y-1">
        {HELP.map(([keys, does]) => (
          <div key={keys}>
            <dt className="inline text-foreground">{keys}</dt>{' '}
            <dd className="inline text-muted-foreground">{does}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}

export function ThreadConsole() {
  const now = useNow();
  const canSay = useCan(caps.say);
  const queryClient = useQueryClient();
  useLiveInvalidate(null, EVENTS, KEYS);

  // Which threads are open is in the address, so a reload or a shared link
  // lands on the same view.
  const [params, setParams] = useSearchParams();
  const selected = params.get('t') ?? '';
  const selection = useMemo(
    () =>
      selected
        .split(',')
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0),
    [selected],
  );
  const select = useCallback(
    (ids: number[]) =>
      setParams(ids.length > 0 ? { t: ids.slice(-MAX_PANES).join(',') } : {}, { replace: true }),
    [setParams],
  );
  const target = targetOf(selection);

  const overview = threadApi.overview.useQuery({ queryKey: [...KEY, 'overview'] });
  const threads = useMemo(
    () =>
      overview.data?.status === 200 ? orderThreads(overview.data.body.threads as ThreadCard[]) : [],
    [overview.data],
  );
  const focused = threads.find((t) => t.id === target) ?? null;

  // The prompt's history is the history of where it is aimed.
  const transcript = threadApi.transcript.useQuery({
    queryKey: [...KEY, 'transcript', target ?? 'general'],
    queryData: { query: target === null ? {} : { thread_id: target } },
  });
  const history =
    transcript.data?.status === 200 ? (transcript.data.body as ThreadTranscript).history : [];

  const [text, setText] = useState(() => readDraft(target));
  // How far back in the history the box is showing; 0 is the unsent line.
  const [back, setBack] = useState(0);
  const [status, setStatus] = useState<ThreadSaid | null>(null);
  const type = (value: string) => {
    setText(value);
    if (back === 0) writeDraft(target, value);
  };
  const recall = (steps: number) => {
    setBack(steps);
    setText(steps === 0 ? readDraft(target) : (history[history.length - steps] ?? ''));
  };

  const wrap = useRef<HTMLDivElement>(null);
  const focusPrompt = useCallback(() => wrap.current?.querySelector('textarea')?.focus(), []);
  // A change of aim brings that thread's unsent line with it.
  useEffect(() => {
    setText(readDraft(target));
    setBack(0);
    focusPrompt();
  }, [target, focusPrompt]);
  // Typing anywhere on the page goes to the prompt, so it never has to be
  // clicked. A key chord is left alone, or copying from the transcript breaks.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey) return;
      const at = document.activeElement;
      if (at instanceof HTMLTextAreaElement || at instanceof HTMLInputElement) return;
      focusPrompt();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusPrompt]);

  const say = threadApi.say.useMutation({
    onSuccess: (result) => {
      const answer = result.body as ThreadSaid;
      setStatus(answer);
      void queryClient.invalidateQueries({ queryKey: [...KEY] });
      // A line Mycroft could not act on stays in the box to be put right.
      if (answer.did === 'error') return;
      writeDraft(target, '');
      setText('');
      setBack(0);
      if (answer.did === 'focus' && answer.thread_id !== null) select([answer.thread_id]);
    },
    onError: () =>
      setStatus({
        did: 'error',
        thread_id: target,
        message: 'Mycroft did not answer. The line is still in the box.',
      }),
  });
  const submit = () => {
    if (text.trim() === '' || say.isPending) return;
    say.mutate({ body: { text, thread_id: target } });
  };

  const onKeys = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
      return;
    }
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      const next = step(
        threads.map((t) => t.id),
        selection[selection.length - 1] ?? null,
        event.key === 'ArrowDown' ? 1 : -1,
      );
      if (next === null) return;
      select(event.shiftKey ? [...selection.filter((id) => id !== next), next] : [next]);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      select([]);
      return;
    }
    if (event.key === 'Tab' && !event.shiftKey) {
      const done = completeName(text, threads);
      if (done === null) return;
      event.preventDefault();
      type(done);
      return;
    }
    const area = event.target instanceof HTMLTextAreaElement ? event.target : null;
    if (!area || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (
      event.key === 'ArrowUp' &&
      back < history.length &&
      caretAtEdge(text, area.selectionStart, 'first')
    ) {
      event.preventDefault();
      recall(back + 1);
    } else if (
      event.key === 'ArrowDown' &&
      back > 0 &&
      caretAtEdge(text, area.selectionEnd, 'last')
    ) {
      event.preventDefault();
      recall(back - 1);
    }
  };

  const waiting = threads.filter((t) => t.state === 'needs_you').length;
  const running = threads.filter((t) => t.state === 'running').length;
  const aim =
    target !== null
      ? (focused?.title ?? `thread ${target}`)
      : selection.length > 1
        ? `mycroft (${selection.length} threads open)`
        : 'mycroft';

  return (
    <div className="flex h-dvh flex-col bg-background font-mono text-sm text-foreground">
      <header className="flex items-center gap-4 border-b bg-card px-4 py-1.5 text-xs">
        <span className="font-semibold">mycroft</span>
        <span className={waiting > 0 ? 'text-warning' : 'text-muted-foreground'}>
          {waiting} need{waiting === 1 ? 's' : ''} you
        </span>
        <span className="text-muted-foreground">{running} running</span>
        <span className="ml-auto flex gap-4 text-muted-foreground">
          <Link to="/sessions" className="hover:underline">
            Sessions
          </Link>
          <Link to="/threads" className="hover:underline">
            Admin
          </Link>
        </span>
      </header>
      <div className="flex min-h-0 flex-1">
        <Rail
          threads={threads}
          selection={selection}
          now={now}
          onPick={(id, add) => {
            select(
              add
                ? selection.includes(id)
                  ? selection.filter((other) => other !== id)
                  : [...selection, id]
                : [id],
            );
            focusPrompt();
          }}
        />
        <main className="flex min-w-0 flex-1">
          {selection.length === 0 ? (
            <Pane threadId={null} now={now} />
          ) : (
            selection.map((id) => <Pane key={id} threadId={id} now={now} />)
          )}
        </main>
        <Context thread={focused} />
      </div>
      <footer className="border-t bg-card">
        <p
          role="status"
          className={cn(
            'min-h-6 truncate px-4 pt-1 text-xs',
            status?.did === 'error' ? 'text-warning' : 'text-muted-foreground',
          )}
        >
          {say.isPending ? '…' : status ? `↳ ${status.message}` : ''}
        </p>
        {/* Keys are read here, on their way to the field, so the field kit's
            own textarea is used as it is. */}
        <div ref={wrap} onKeyDownCapture={onKeys} className="flex items-start gap-2 px-4 pb-3 pt-1">
          <span className="max-w-[40%] shrink-0 truncate pt-2 text-primary" title={aim}>
            {aim} ›
          </span>
          <TextareaField
            className="min-w-0 flex-1"
            label={`Prompt for ${aim}`}
            hideLabel
            mono
            rows={Math.min(8, Math.max(1, text.split('\n').length))}
            value={text}
            onChange={type}
            disabled={!canSay}
            placeholder={
              canSay
                ? target === null
                  ? 'What do you want done? A plain line starts a new thread.'
                  : 'Say something to this thread.'
                : 'You are not allowed to type here.'
            }
          />
        </div>
      </footer>
    </div>
  );
}
