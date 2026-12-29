import type { CoreChoice, QuestionOption } from '@app/shared/operatorQuestion/question.js';
import type { TranscriptItem } from '@app/shared/thread/threadConsole.js';
import { cn } from '../../lib/utils.js';
import { Markdown } from '../../ui/Markdown.js';
import { PurposeMark } from './PurposeMark.js';

// A question put to the operator, as it stands in the thread's history: the
// question, and once answered, the option chosen and what came of it. An open
// one is answered in the yellow box at the foot of the thread (NeedsDock), the
// one place every question is answered (the operator, 2026-12-28).

/** What each choice of Mycroft's own questions does, said as it is. */
const CORE_CHOICE_DOES: Record<CoreChoice, string> = {
  deliver: 'takes the work as it stands, and pushes and merges nothing more',
  send_back: 'starts a fresh piece of work with your notes and the review',
  leave: 'leaves the work as it is, undelivered, until you say',
  merge: 'merges the pull requests, and deploys nothing',
  change: 'merges nothing; what you type next becomes work',
  not_now: 'changes nothing; this stays here for when you are ready',
  retry_step: 'starts a fresh piece of work on the step, from what the last one left',
  drop_step: 'drops the step and any step that needs it; the rest of the plan carries on',
  stop_plan: 'starts nothing more of the plan; what is finished stays',
};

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
  if (action.do === 'delete_thread') return 'deletes the thread, those under it and their history';
  if (action.do === 'settle_delivery')
    return action.how === 'send_back'
      ? 'sends each piece back with your notes'
      : action.how === 'deliver'
        ? 'takes it as delivered'
        : 'sends nothing';
  if (action.do === 'continue_work')
    return action.change ? 'carries the piece of work on that way' : 'leaves the piece as it is';
  if (action.do === 'core_choice') return CORE_CHOICE_DOES[action.choice];
  return `says it in thread ${action.thread}`;
}

export function QuestionCard({
  item,
  time,
  core = false,
}: {
  item: TranscriptItem;
  time: string;
  /**
   * In a thread Mycroft's core speaks for, a question is one of Mycroft's own
   * lines where it was asked, and nothing more: the yellow box at the foot is
   * the one place that says it waits on the operator.
   */
  core?: boolean;
}) {
  const question = item.question;
  if (!question) return null;
  const open = question.status === 'open';
  return (
    <li
      className={cn(
        'mt-3 border-l-2 py-1.5 pl-3 pr-2',
        core
          ? 'border-foreground bg-card'
          : open
            ? 'border-warning bg-warning/5'
            : 'border-muted bg-card',
      )}
    >
      {core ? (
        <p className="text-[11px] text-muted-foreground">
          <span className="font-semibold text-foreground">Mycroft</span> · {time}
        </p>
      ) : (
        <p className="text-[11px] text-muted-foreground">
          {item.from ? <PurposeMark purpose={item.from.purpose} className="mr-1" /> : null}
          <span className="font-semibold text-foreground">{item.from?.title ?? item.who}</span>
          {' · '}
          {open ? (question.blocking ? 'asks you, and waits for the answer' : 'asks you') : 'asked'}{' '}
          · {time}
        </p>
      )}
      <Markdown text={question.question} mode="markdown" />
      {/* An open question is answered in one place, the yellow box at the foot
          of the thread (NeedsDock), so it never shows two sets of buttons. */}
      {open && !core ? (
        <p className="mt-1.5 text-[11px] font-semibold text-warning">
          ↓ Waiting on you: answer it in the yellow box below, or type in the line.
        </p>
      ) : null}
      <div className={cn('mt-2 flex flex-wrap gap-1.5', open ? 'hidden' : '')}>
        {question.options.map((option, index) => {
          const number = index + 1;
          const recommended = question.recommended === number;
          const chosen = !open && question.answer?.startsWith(option.label);
          const does = willDo(option);
          return (
            <button
              key={option.label}
              type="button"
              disabled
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
      {open ? null : (
        <p className="mt-1.5 text-[11px] text-muted-foreground">
          Answered: <span className="text-foreground">{question.answer}</span>
          {question.outcome ? ` · ${question.outcome}` : ''}
        </p>
      )}
    </li>
  );
}
