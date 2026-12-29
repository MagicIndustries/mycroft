import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { NeedsYouItem, ThreadSaid } from '@app/shared/thread/threadConsole.js';
import { cn } from '../../lib/utils.js';
import { Markdown } from '../../ui/Markdown.js';
import { agentSessionApi } from '../agentSession/agentSession.api.js';
import { elapsed } from '../agentSession/sessionDisplay.js';
import { choicesOf, type NeedAct } from './needsChoices.js';
import { threadApi } from './thread.api.js';

// Everything that waits on the operator, as one list in the main window (their
// ask, 2026-12-22). One item has the focus: the prompt below is aimed at it,
// its choices answer it in place (Alt 1, Alt 2, ... from the keyboard), and
// typing replies to its thread, or starts a thread from a notice.

/**
 * Carries out a choice made in the list. `reply` and `start` only put the
 * caret in the prompt: what is typed there does the rest.
 */
export function useNeedActs(focusPrompt: () => void) {
  const queryClient = useQueryClient();
  const [failed, setFailed] = useState<string | null>(null);
  const settled = {
    onSuccess: () => {
      setFailed(null);
      void queryClient.invalidateQueries({ queryKey: ['threads'] });
    },
    onError: () => setFailed('That answer did not arrive. It may already have been dealt with.'),
  };
  const decide = agentSessionApi.decide.useMutation(settled);
  const decideAccess = agentSessionApi.decideAccess.useMutation(settled);
  const decideWork = agentSessionApi.decideWork.useMutation(settled);
  const decideProposal = agentSessionApi.decideProposal.useMutation(settled);
  const decideDeploy = agentSessionApi.decideDeploy.useMutation(settled);
  const parkedDone = agentSessionApi.parkedDone.useMutation(settled);
  const answer = threadApi.answerQuestion.useMutation({
    ...settled,
    onSuccess: (result) => {
      const said = result.body as { ok: boolean; message: string };
      setFailed(said.ok ? null : said.message);
      void queryClient.invalidateQueries({ queryKey: ['threads'] });
    },
  });
  const notice = threadApi.settleNotice.useMutation({
    ...settled,
    onSuccess: (result) => {
      const said = result.body as ThreadSaid;
      setFailed(said.did === 'error' ? said.message : null);
      void queryClient.invalidateQueries({ queryKey: ['threads'] });
    },
  });
  // Words for a line that waits on the operator but asks nothing in particular
  // (a held line, a parked item): they go to its thread as typed there.
  const say = threadApi.say.useMutation({
    ...settled,
    onSuccess: (result) => {
      const said = result.body as ThreadSaid;
      setFailed(said.did === 'error' ? said.message : null);
      void queryClient.invalidateQueries({ queryKey: ['threads'] });
    },
  });
  const busy =
    say.isPending ||
    decide.isPending ||
    decideAccess.isPending ||
    decideWork.isPending ||
    decideProposal.isPending ||
    decideDeploy.isPending ||
    parkedDone.isPending ||
    answer.isPending ||
    notice.isPending;

  const run = (item: NeedsYouItem, act: NeedAct) => {
    if (busy) return;
    const need = item.need;
    switch (act.do) {
      case 'reply':
      case 'start':
        focusPrompt();
        return;
      case 'dismiss':
        if (item.notice_id !== null) notice.mutate({ body: { id: item.notice_id, do: 'dismiss' } });
        return;
      case 'option':
        if (item.question)
          answer.mutate({ params: { id: item.question.id }, body: { option: act.option } });
        return;
      case 'done':
        if (need?.parked_id != null) parkedDone.mutate({ params: { id: need.parked_id } });
        return;
      case 'decide': {
        if (!need) return;
        const body = { decision: act.decision };
        if (need.approval_id !== null) decide.mutate({ params: { id: need.approval_id }, body });
        else if (need.access_id !== null)
          decideAccess.mutate({ params: { id: need.access_id }, body });
        else if (need.work_id !== null) decideWork.mutate({ params: { id: need.work_id }, body });
        else if (need.proposal_id !== null)
          decideProposal.mutate({ params: { id: need.proposal_id }, body });
        else if (need.deploy_id !== null)
          decideDeploy.mutate({ params: { id: need.deploy_id }, body });
        return;
      }
    }
  };
  /** The operator's own words for an item: answer a question, start a thread from a notice, or say it in its thread. */
  const reply = (item: NeedsYouItem, text: string) => {
    if (item.question) {
      answer.mutate({ params: { id: item.question.id }, body: { text } });
      return;
    }
    if (item.kind === 'notice' && item.notice_id !== null) {
      notice.mutate({ body: { id: item.notice_id, do: 'start', text } });
      return;
    }
    if (item.thread_id !== null) say.mutate({ body: { text, thread_id: item.thread_id } });
  };
  return { run, reply, busy, failed };
}

const KIND_MARK: Record<NeedsYouItem['kind'], string> = {
  need: '!',
  question: '?',
  held: '…',
  notice: '✉',
};

export function NeedsList({
  items,
  focus,
  now,
  onFocus,
  onOpen,
  acts,
}: {
  items: NeedsYouItem[];
  /** The key of the item the prompt is aimed at. */
  focus: string | null;
  now: Date;
  onFocus: (key: string) => void;
  onOpen: (threadId: number) => void;
  acts: ReturnType<typeof useNeedActs>;
}) {
  const focusedRow = useRef<HTMLLIElement>(null);
  // Moving the focus with the keys brings the item into view; nothing else
  // scrolls the list (the operator's place is never moved for them).
  useEffect(() => {
    if (focus !== null) focusedRow.current?.scrollIntoView({ block: 'nearest' });
  }, [focus]);
  return (
    <section aria-label="Needs you" className="flex min-w-0 flex-1 flex-col">
      <header className="flex items-baseline gap-3 border-b px-4 py-1.5 text-xs">
        <span className="font-semibold uppercase tracking-wide text-warning">Needs you</span>
        <span className="text-muted-foreground">
          {items.length === 0 ? 'nothing waits on you' : `${items.length} waiting, oldest first`}
        </span>
        <span className="ml-auto text-muted-foreground">
          ↑ ↓ choose · Alt 1–9 answer · type to reply · Enter opens · Esc leaves
        </span>
      </header>
      <ul className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {items.map((item) => {
          const focused = item.key === focus;
          const choices = choicesOf(item);
          return (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the keys are read at the prompt, which keeps the caret
            <li
              key={item.key}
              ref={focused ? focusedRow : undefined}
              aria-current={focused ? 'true' : undefined}
              onClick={() => onFocus(item.key)}
              className={cn(
                'mb-1.5 cursor-default rounded border-l-2 px-3 py-2',
                focused ? 'border-warning bg-warning/10' : 'border-transparent hover:bg-muted/40',
              )}
            >
              <p className="flex items-baseline gap-2 text-xs">
                <span aria-hidden="true" className="w-3 text-warning">
                  {KIND_MARK[item.kind]}
                </span>
                {item.thread_id !== null ? (
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      if (item.thread_id !== null) onOpen(item.thread_id);
                    }}
                    className="font-semibold hover:underline"
                    title="Open the thread"
                  >
                    {item.title}
                  </button>
                ) : (
                  <span className="font-semibold">{item.title}</span>
                )}
                <span className="text-muted-foreground">{item.reason}</span>
                <span className="ml-auto shrink-0 text-muted-foreground">
                  {elapsed(item.since, now)}
                </span>
              </p>
              {item.detail ? (
                <Markdown
                  text={item.detail}
                  mode="markdown"
                  breaks
                  className={cn('mt-1 pl-5 text-sm', focused ? '' : 'line-clamp-3')}
                />
              ) : null}
              <p className="mt-1.5 flex flex-wrap gap-1.5 pl-5 text-xs">
                {choices.map((choice, index) => (
                  <button
                    key={choice.label}
                    type="button"
                    disabled={acts.busy}
                    title={choice.hint}
                    onClick={(event) => {
                      event.stopPropagation();
                      onFocus(item.key);
                      acts.run(item, choice.act);
                    }}
                    className={cn(
                      'rounded border px-2.5 py-0.5',
                      choice.tone === 'yes'
                        ? 'border-success font-semibold text-success hover:bg-success/10'
                        : choice.tone === 'no'
                          ? 'border-warning font-semibold text-warning hover:bg-warning/10'
                          : choice.tone === 'type'
                            ? 'border-primary/60 text-primary hover:bg-primary/10'
                            : 'hover:bg-muted',
                    )}
                  >
                    {focused && index < 9 ? (
                      <span className="mr-1.5 text-[10px] text-muted-foreground">⌥{index + 1}</span>
                    ) : null}
                    {choice.label}
                  </button>
                ))}
              </p>
            </li>
          );
        })}
      </ul>
      {acts.failed ? (
        <p className="border-t px-4 py-1 text-xs text-warning">{acts.failed}</p>
      ) : null}
    </section>
  );
}
