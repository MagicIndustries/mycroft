import { useEffect, useState } from 'react';
import type { NeedsYouItem } from '@app/shared/thread/threadConsole.js';
import { TextField } from '../../form/TextField.js';
import { cn } from '../../lib/utils.js';
import { Markdown } from '../../ui/Markdown.js';
import { elapsed } from '../agentSession/sessionDisplay.js';
import { choicesOf } from './needsChoices.js';
import type { useNeedActs } from './NeedsList.js';

// What waits on the operator in a thread and the threads under it, in one
// place and one look, whatever it is: a session's question, Mycroft's own
// (built work, a release), a permission, a held line. The operator,
// 2026-12-28: "any time there's a question for me it should come up the same
// way, showing highlighted in yellow ... I should be able to type my answer
// straight into mycroft or click buttons for options / answers. if there are
// multiple questions in a thread it should show that but show them one at a
// time, and let me switch between them".
//
// One item is shown at a time; the prompt line below answers the one shown
// (ThreadConsole), and so does the box here.

/** Which of `items` to show: the one shown before while it is still there, else the first. */
export function shownOf(items: NeedsYouItem[], key: string | null): NeedsYouItem | null {
  return items.find((i) => i.key === key) ?? items[0] ?? null;
}

/** Whether typed words answer an item, and so whether the prompt line is aimed at it. */
export const typeable = (item: NeedsYouItem): boolean =>
  choicesOf(item).some((c) => c.act.do === 'reply' || c.act.do === 'start');

export function NeedsDock({
  items,
  threadId,
  shownKey,
  onShow,
  onReply,
  onOpen,
  acts,
  now,
  attend,
}: {
  /** What waits on the operator here and under here, oldest first. */
  items: NeedsYouItem[];
  /** The thread whose pane this is. */
  threadId: number;
  shownKey: string | null;
  onShow: (key: string) => void;
  /** Words typed in the box, for the item shown. */
  onReply: (item: NeedsYouItem, text: string) => void;
  onOpen: (threadId: number) => void;
  acts: ReturnType<typeof useNeedActs>;
  now: Date;
  /** Changes each time the operator is sent here for something that needs them. */
  attend: number;
}) {
  const [text, setText] = useState('');
  const shown = shownOf(items, shownKey);
  const at = shown ? items.indexOf(shown) : -1;
  // The box is for the item shown: moving to another clears it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: cleared on a change of item only
  useEffect(() => setText(''), [shown?.key]);
  if (!shown) return null;
  const choices = choicesOf(shown).filter((c) => c.act.do !== 'reply' && c.act.do !== 'start');
  const words = typeable(shown);
  const go = (by: 1 | -1) => {
    const next = items[(at + by + items.length) % items.length];
    if (next) onShow(next.key);
  };
  const send = () => {
    if (!text.trim()) return;
    onReply(shown, text.trim());
    setText('');
  };
  return (
    <section
      // A new key restarts the animation each time the operator is sent here.
      key={attend}
      aria-label="Needs you"
      className={cn(
        'border-t-2 border-warning bg-warning/10 px-4 py-2 text-sm',
        attend > 0 ? 'attend' : '',
      )}
    >
      <header className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold uppercase tracking-wide text-warning">! Needs you</span>
        {items.length > 1 ? (
          <span className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => go(-1)}
              className="rounded px-1 text-muted-foreground hover:bg-warning/20 hover:text-foreground"
              title="The one before"
            >
              <span aria-hidden="true">‹</span>
              <span className="sr-only">Previous</span>
            </button>
            {items.map((item, index) => (
              <button
                key={item.key}
                type="button"
                aria-current={item.key === shown.key ? 'true' : undefined}
                onClick={() => onShow(item.key)}
                title={`${item.title}: ${item.reason}`}
                className={cn(
                  'h-5 min-w-5 rounded px-1 text-[11px]',
                  item.key === shown.key
                    ? 'bg-warning font-semibold text-background'
                    : 'border border-warning/50 text-warning hover:bg-warning/20',
                )}
              >
                {index + 1}
              </button>
            ))}
            <button
              type="button"
              onClick={() => go(1)}
              className="rounded px-1 text-muted-foreground hover:bg-warning/20 hover:text-foreground"
              title="The next one"
            >
              <span aria-hidden="true">›</span>
              <span className="sr-only">Next</span>
            </button>
            <span className="text-muted-foreground">
              {at + 1} of {items.length}
            </span>
          </span>
        ) : null}
        <span className="ml-auto text-muted-foreground">{elapsed(shown.since, now)}</span>
      </header>
      <p className="mt-1 text-xs text-muted-foreground">
        {shown.thread_id !== null && shown.thread_id !== threadId ? (
          <>
            From{' '}
            <button
              type="button"
              onClick={() => shown.thread_id !== null && onOpen(shown.thread_id)}
              className="font-semibold text-foreground hover:underline"
              title="Open that thread"
            >
              {shown.title}
            </button>
            {' · '}
          </>
        ) : null}
        {shown.reason}
      </p>
      {shown.detail ? (
        <Markdown
          text={shown.detail}
          mode="markdown"
          breaks
          className="mt-1 max-h-[40vh] overflow-y-auto"
        />
      ) : null}
      {choices.length > 0 ? (
        <p className="mt-2 flex flex-wrap gap-1.5 text-xs">
          {choices.map((choice, index) => (
            <button
              key={choice.label}
              type="button"
              disabled={acts.busy}
              title={choice.hint}
              onClick={() => acts.run(shown, choice.act)}
              className={cn(
                'rounded-md border px-2.5 py-1 text-left',
                choice.tone === 'yes'
                  ? 'border-success font-semibold text-success hover:bg-success/10'
                  : choice.tone === 'no'
                    ? 'border-warning font-semibold text-warning hover:bg-warning/10'
                    : 'border-warning/60 hover:bg-warning/20',
              )}
            >
              <span className="mr-1.5 text-[10px] text-muted-foreground">⌥{index + 1}</span>
              {choice.label}
            </button>
          ))}
        </p>
      ) : null}
      {words ? (
        // Enter in the box answers, as it does in the prompt line.
        // biome-ignore lint/a11y/noStaticElementInteractions: the keys come from the field inside
        <div
          className="mt-2 flex items-end gap-1.5"
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              send();
            }
          }}
        >
          <TextField
            label="Your answer"
            hideLabel
            value={text}
            onChange={setText}
            placeholder={
              shown.kind === 'notice'
                ? 'What you want done with it (or type in the line below)'
                : 'Your answer (or type it in the line below)'
            }
            className="min-w-0 flex-1"
          />
          <button
            type="button"
            disabled={!text.trim() || acts.busy}
            onClick={send}
            className="rounded-md border border-warning px-2.5 py-1 text-xs font-semibold text-warning hover:bg-warning/20 disabled:opacity-50"
          >
            {shown.kind === 'notice' ? 'Start' : 'Answer'}
          </button>
        </div>
      ) : null}
      {acts.failed ? <p className="mt-1 text-xs text-warning">{acts.failed}</p> : null}
    </section>
  );
}
