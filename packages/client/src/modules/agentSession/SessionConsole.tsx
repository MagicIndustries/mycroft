import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import {
  SessionSendSchema,
  type SessionSend,
  type SessionTimeline,
} from '@app/shared/agentSession/agentSession.schemas.js';
import type { BridgeDelivery } from '@app/shared/bridge/bridge.constants.js';
import { agentSessionCapabilities as caps } from '@app/shared/agentSession/agentSession.capabilities.js';
import { cn } from '../../lib/utils.js';
import { RecordView, Section, formatWhen } from '../../ui/RecordView.js';
import { SchemaForm } from '../../ui/SchemaForm.js';
import { useNotification } from '../../ui/Toasts.js';
import { useLiveInvalidate } from '../../ui/useLiveInvalidate.js';
import { useCan } from '../auth/Guarded.js';
import { agentSessionApi } from './agentSession.api.js';
import {
  CONSOLE_EVENTS,
  CONSOLE_KEY,
  CONSOLE_KEYS,
  LAUNCH_LABEL,
  StatePill,
} from './sessionDisplay.js';

// One session, as a conversation: what it was asked, what it said, the bus
// messages it sent and received, and a box to say something to it. Open on
// any device; it follows the session by server push.

type Item = SessionTimeline['items'][number];

// What the person is told after sending, by how the message will arrive.
const DELIVERY: Record<BridgeDelivery, string> = {
  held: 'Delivered: the session was waiting and has it now.',
  working: 'Sent: it arrives when the session finishes its current turn.',
  woken: 'Sent: the session was idle and has been restarted with it.',
  queued:
    'Queued: this session was started in a terminal, so it arrives with its next prompt there.',
};

const WHO: Record<Item['kind'], (item: Item) => string> = {
  prompt: () => 'Prompt',
  reply: () => 'Session',
  received: (item) => `From ${item.peer ?? 'mycroft'}`,
  sent: (item) => `To ${item.peer ?? 'mycroft'}`,
  report: () => 'Reported to Mycroft',
  lifecycle: () => '',
};

function TimelineItem({ item }: { item: Item }) {
  if (item.kind === 'lifecycle') {
    return (
      <li className="py-1 text-center text-xs text-muted-foreground">
        {item.text} · {formatWhen(item.at)}
      </li>
    );
  }
  // What the session itself said sits left; everything said TO it sits right.
  const outgoing = item.kind === 'reply' || item.kind === 'sent' || item.kind === 'report';
  return (
    <li className={cn('flex', outgoing ? 'justify-start' : 'justify-end')}>
      <div
        className={cn(
          'max-w-[85%] rounded-lg border px-3 py-2',
          outgoing ? 'bg-card' : 'bg-primary/10',
        )}
      >
        <p className="text-xs font-medium text-muted-foreground">
          {WHO[item.kind](item)} · {formatWhen(item.at)}
        </p>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm">{item.text}</p>
      </div>
    </li>
  );
}

export function SessionConsole() {
  const { id } = useParams();
  const sessionId = Number(id);
  const canMessage = useCan(caps.message);
  const { addNotification } = useNotification();
  useLiveInvalidate(null, CONSOLE_EVENTS, CONSOLE_KEYS);

  const timeline = agentSessionApi.timeline.useQuery({
    queryKey: [...CONSOLE_KEY, 'timeline', sessionId],
    queryData: { params: { id: sessionId }, query: {} },
  });

  // A sent message clears the box by remounting the form.
  const [draft, setDraft] = useState(0);
  const send = agentSessionApi.send.useMutation({
    onSuccess: (result) => {
      setDraft((n) => n + 1);
      addNotification({ message: DELIVERY[result.body.how], type: 'info' });
    },
  });

  // Keep the newest entry in view as the conversation grows.
  const end = useRef<HTMLDivElement>(null);
  const count = timeline.data?.status === 200 ? timeline.data.body.items.length : 0;
  useEffect(() => {
    if (count > 0) end.current?.scrollIntoView({ block: 'end' });
  }, [count]);

  if (timeline.isPending) return <p>Loading…</p>;
  if (timeline.isError || timeline.data.status !== 200) return <p>Session not found.</p>;
  const { session, items } = timeline.data.body as SessionTimeline;

  return (
    <RecordView
      backTo="/sessions"
      backLabel="Sessions"
      title={session.title}
      titleExtras={<StatePill state={session.state} />}
      subtitle={
        <span className="text-sm text-muted-foreground">
          {LAUNCH_LABEL[session.launch]} · {session.cwd || 'no folder reported'}
        </span>
      }
    >
      <Section title="Conversation">
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing has happened in this session yet.</p>
        ) : (
          <ol className="space-y-3">
            {items.map((item) => (
              <TimelineItem key={item.key} item={item} />
            ))}
          </ol>
        )}
        <div ref={end} />
      </Section>
      {session.state === 'ended' ? (
        <p className="text-sm text-muted-foreground">
          This session has ended and cannot receive messages.
        </p>
      ) : canMessage ? (
        <Section title="Send a message">
          <SchemaForm<SessionSend>
            key={draft}
            schema={SessionSendSchema}
            submitLabel="Send"
            submitting={send.isPending}
            error={send.isError}
            serverError={send.error}
            onSubmit={(body) => send.mutate({ params: { id: sessionId }, body })}
          />
        </Section>
      ) : null}
    </RecordView>
  );
}
