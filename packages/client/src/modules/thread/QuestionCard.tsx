import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { QuestionAnswered, QuestionOption } from '@app/shared/operatorQuestion/question.js';
import type { TranscriptItem } from '@app/shared/thread/threadConsole.js';
import { TextField } from '../../form/TextField.js';
import { cn } from '../../lib/utils.js';
import { Markdown } from '../../ui/Markdown.js';
import { serverMessage, useNotification } from '../../ui/Toasts.js';
import { PurposeMark } from './PurposeMark.js';
import { threadApi } from './thread.api.js';

// A question a session put to the operator, as a card: the question, a button
// per option, and a box for an answer in their own words. The choice goes back
// without any model reading it; an option that carries an action is carried
// out by Mycroft, and the card says so.

/** What choosing an option makes Mycroft do, in words. */
function willDo(option: QuestionOption): string | null {
  const action = option.action;
  if (!action || action.do === 'reply') return null;
  if (action.do === 'start_thread') return `starts the thread "${action.title}"`;
  if (action.do === 'release_step') return 'lets this piece go ahead';
  if (action.do === 'cancel_step') return 'leaves this piece out';
  if (action.do === 'release_batch')
    return action.how === 'merge_deploy'
      ? 'merges them, tests them together and deploys them to test'
      : action.how === 'merge'
        ? 'merges them, and deploys nothing'
        : 'does nothing yet';
  if (action.do === 'deploy_to') return `deploys ${action.ref}`;
  if (action.do === 'settle_delivery')
    return action.how === 'send_back'
      ? 'sends each piece back with your notes'
      : action.how === 'deliver'
        ? 'takes it as delivered'
        : 'sends nothing';
  return `says it in thread ${action.thread}`;
}

export function QuestionCard({ item, time }: { item: TranscriptItem; time: string }) {
  const question = item.question;
  const queryClient = useQueryClient();
  const { addNotification } = useNotification();
  const [text, setText] = useState('');
  const answer = threadApi.answerQuestion.useMutation({
    onSuccess: (result) => {
      const said = result.body as QuestionAnswered;
      addNotification({ message: said.message, type: said.ok ? 'info' : 'error' });
      void queryClient.invalidateQueries({ queryKey: ['threads'] });
    },
    onError: (error: unknown) =>
      addNotification({ message: serverMessage(error, 'Could not answer it'), type: 'error' }),
  });
  if (!question) return null;
  const open = question.status === 'open';
  const send = (body: { option?: number; text?: string }) =>
    answer.mutate({ params: { id: question.id }, body });
  return (
    <li
      className={cn(
        'mt-3 border-l-2 py-1.5 pl-3 pr-2',
        open ? 'border-warning bg-warning/5' : 'border-muted bg-card',
      )}
    >
      <p className="text-[11px] text-muted-foreground">
        {item.from ? <PurposeMark purpose={item.from.purpose} className="mr-1" /> : null}
        <span className="font-semibold text-foreground">{item.from?.title ?? item.who}</span>
        {' · '}
        {open ? (question.blocking ? 'asks you, and waits for the answer' : 'asks you') : 'asked'} ·{' '}
        {time}
      </p>
      <Markdown text={question.question} mode="markdown" />
      <div className="mt-2 flex flex-wrap gap-1.5">
        {question.options.map((option, index) => {
          const number = index + 1;
          const recommended = question.recommended === number;
          const chosen = !open && question.answer?.startsWith(option.label);
          const does = willDo(option);
          return (
            <button
              key={option.label}
              type="button"
              disabled={!open || answer.isPending}
              // Words typed in the box go with the choice: "send it back" with
              // the notes written above it.
              onClick={() =>
                send({ option: number, ...(text.trim() ? { text: text.trim() } : {}) })
              }
              title={[option.detail, does ? `Choosing it ${does}.` : null]
                .filter(Boolean)
                .join('\n')}
              className={cn(
                'rounded-md border px-2.5 py-1 text-left text-xs',
                open ? 'hover:border-primary hover:bg-primary/10' : 'cursor-default opacity-60',
                recommended && open ? 'border-primary/70' : '',
                chosen ? 'border-success bg-success/10 opacity-100' : '',
              )}
            >
              {/* Numbered, as everything shown for an answer is (the operator, 2026-12-27). */}
              <span className="font-medium">
                {number}. {option.label}
              </span>
              {recommended ? (
                <span className="ml-1.5 text-[10px] text-primary">recommended</span>
              ) : null}
              {does ? (
                <span className="block text-[10px] text-muted-foreground">{does}</span>
              ) : null}
            </button>
          );
        })}
      </div>
      {open ? (
        <div className="mt-2 flex items-end gap-1.5">
          <TextField
            label="Answer in your own words"
            hideLabel
            value={text}
            onChange={setText}
            placeholder="Or answer in your own words"
            className="min-w-0 flex-1"
          />
          <button
            type="button"
            disabled={!text.trim() || answer.isPending}
            onClick={() => send({ text: text.trim() })}
            className="rounded-md border px-2.5 py-1 text-xs hover:bg-muted"
          >
            Answer
          </button>
        </div>
      ) : (
        <p className="mt-1.5 text-[11px] text-muted-foreground">
          Answered: <span className="text-foreground">{question.answer}</span>
          {question.outcome ? ` · ${question.outcome}` : ''}
        </p>
      )}
    </li>
  );
}
