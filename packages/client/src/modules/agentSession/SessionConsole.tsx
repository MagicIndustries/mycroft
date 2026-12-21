import { BranchLink, CommitLink } from '../../ui/GitLinks.js';
import { Fragment, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import {
  SessionParkSchema,
  SessionSendSchema,
  type SessionPark,
  type SessionSend,
  type SessionTimeline,
} from '@app/shared/agentSession/agentSession.schemas.js';
import type { BridgeDelivery } from '@app/shared/bridge/bridge.constants.js';
import { agentSessionCapabilities as caps } from '@app/shared/agentSession/agentSession.capabilities.js';
import { Button } from '../../components/ui/button.js';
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
  NeedsPill,
  StatePill,
  elapsed,
  factsOf,
  gitLine,
  leftOff,
  stateFor,
  useNow,
} from './sessionDisplay.js';
import { Markdown } from '../../ui/Markdown.js';
import { isAtBottom, scrollParent, scrollToEnd, scrollWithin } from '../../ui/scrollFollow.js';

// One session, as a conversation: what it was asked, what it said, the bus
// messages it sent and received, and a box to say something to it. Open on
// any device; it follows the session by server push.
//
// It opens on a handover: where the work stands and what it wants, gathered
// when its last turn ended. The conversation below carries a line at the point
// this person last looked, so coming back starts from there and not from the
// top.

const PARK_HELP = {
  note: 'What you meant to come back to.',
  trigger:
    "'session_idle' brings it back when this session next finishes a turn; 'next_day' brings it back when your next day starts (set in Settings).",
};

type Item = SessionTimeline['items'][number];

// What the person is told after sending, by how the message will arrive.
const DELIVERY: Record<BridgeDelivery, string> = {
  held: 'Delivered: the session was waiting and has it now.',
  working: 'Sent: it arrives when the session finishes its current turn.',
  woken: 'Sent: the session was idle and has been restarted with it.',
  starting: 'Sent: the session is starting; it arrives as soon as that has finished.',
  queued:
    'Queued: this session was started in a terminal, so it arrives with its next prompt there.',
  kept: 'Kept: the session gets it with its next turn.',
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
        {/* What a session wrote is markdown; what was typed to it keeps its line breaks. */}
        <Markdown text={item.text} mode="markdown" breaks={!outgoing} className="mt-1 text-sm" />
      </div>
    </li>
  );
}

export function SessionConsole() {
  const { id } = useParams();
  const sessionId = Number(id);
  const canMessage = useCan(caps.message);
  const canPark = useCan(caps.park);
  const canEnd = useCan(caps.end);
  const now = useNow();
  // When this screen was opened: the passive "you have been here" clock.
  const [opened] = useState(() => new Date());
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

  // Tell the server this person is looking now, once per visit, and keep when
  // they last looked: the conversation marks that point.
  const [previous, setPrevious] = useState<Date | null | undefined>(undefined);
  const seen = agentSessionApi.seen.useMutation({
    onSuccess: (result) =>
      setPrevious(result.body.previous ? new Date(result.body.previous) : null),
  });
  const markSeen = seen.mutate;
  useEffect(() => {
    markSeen({ params: { id: sessionId } });
  }, [markSeen, sessionId]);

  const [parkDraft, setParkDraft] = useState(0);
  const park = agentSessionApi.park.useMutation({
    onSuccess: () => {
      setParkDraft((n) => n + 1);
      addNotification({ message: 'Parked. It will come back in "Needs you".', type: 'info' });
    },
  });
  const parkedDone = agentSessionApi.parkedDone.useMutation();
  const endSession = agentSessionApi.end.useMutation();
  const archive = agentSessionApi.archive.useMutation();

  // On arrival, start at the point this person last looked. After that the
  // newest entry is followed only while they are already at the bottom: once
  // they have scrolled up to read, the screen never moves under them.
  const end = useRef<HTMLDivElement>(null);
  const marker = useRef<HTMLLIElement>(null);
  const arrived = useRef(false);
  const atBottom = useRef(true);
  const count = timeline.data?.status === 200 ? timeline.data.body.items.length : 0;
  const shown = count > 0;
  // Where they have scrolled to is noted as they scroll, so it is known
  // before new entries change the height.
  useEffect(() => {
    if (!shown || !end.current) return;
    const box = scrollParent(end.current);
    const page = box === (document.scrollingElement ?? document.documentElement);
    const note = () => {
      atBottom.current = isAtBottom(
        box.scrollHeight,
        box.scrollTop,
        page ? window.innerHeight : box.clientHeight,
      );
    };
    const heard: EventTarget = page ? window : box;
    heard.addEventListener('scroll', note, { passive: true });
    return () => heard.removeEventListener('scroll', note);
  }, [shown]);
  useEffect(() => {
    if (count === 0 || previous === undefined || !end.current) return;
    const box = scrollParent(end.current);
    if (!arrived.current) {
      if (marker.current) scrollWithin(box, marker.current, 'start');
      else scrollToEnd(box);
      const page = box === (document.scrollingElement ?? document.documentElement);
      atBottom.current = isAtBottom(
        box.scrollHeight,
        box.scrollTop,
        page ? window.innerHeight : box.clientHeight,
      );
    } else if (atBottom.current) scrollToEnd(box);
    arrived.current = true;
  }, [count, previous]);

  if (timeline.isPending) return <p>Loading…</p>;
  if (timeline.isError || timeline.data.status !== 200) return <p>Session not found.</p>;
  const { session, items, parked } = timeline.data.body as SessionTimeline;
  const facts = factsOf(session);
  const line = leftOff(session);
  const git = gitLine(facts);
  // The first thing that happened after this person last looked.
  const firstNew = previous ? items.findIndex((item) => new Date(item.at) > previous) : -1;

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
      <Section title="Where it stands">
        <dl className="space-y-2 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Left off</dt>
            <dd>{line ?? 'Nothing recorded yet.'}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Needs from you</dt>
            <dd className="flex flex-wrap items-center gap-2">
              {session.needs === 'nothing' ? (
                'Nothing.'
              ) : (
                <>
                  <NeedsPill needs={session.needs} />
                  {session.needsNote}
                </>
              )}
            </dd>
          </div>
          {facts?.lastAsk ? (
            <div>
              <dt className="text-xs text-muted-foreground">Last asked</dt>
              <dd>{facts.lastAsk}</dd>
            </div>
          ) : null}
          {git ? (
            <div>
              <dt className="text-xs text-muted-foreground">In git</dt>
              <dd>
                {facts?.branch ? (
                  <>
                    <BranchLink web={facts.repoUrl} branch={facts.branch} />
                    {' · '}
                  </>
                ) : null}
                {git}
                {facts && facts.commits.length > 0 ? (
                  <ul className="mt-1 font-mono text-xs text-muted-foreground">
                    {facts.commits.map((commit) => {
                      // Each is a short hash, a space, and the commit's subject.
                      const [sha = '', ...subject] = commit.split(' ');
                      return (
                        <li key={commit}>
                          <CommitLink web={facts.repoUrl} sha={sha} /> {subject.join(' ')}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </dd>
            </div>
          ) : null}
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">
          {stateFor(session, now)} · you have been here {elapsed(opened, now)}
        </p>
        {canEnd ? (
          <div className="mt-3">
            {session.state === 'ended' ? (
              session.archived ? null : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={archive.isPending}
                  onClick={() => archive.mutate({ params: { id: sessionId } })}
                >
                  Archive
                </Button>
              )
            ) : (
              <Button
                variant="outline"
                size="sm"
                disabled={endSession.isPending}
                onClick={() => endSession.mutate({ params: { id: sessionId } })}
              >
                End session
              </Button>
            )}
          </div>
        ) : null}
      </Section>
      <Section title="Conversation">
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing has happened in this session yet.</p>
        ) : (
          <ol className="space-y-3">
            {items.map((item, index) => (
              <Fragment key={item.key}>
                {index === firstNew && index > 0 ? (
                  <li
                    ref={marker}
                    className="border-t pt-2 text-center text-xs font-medium text-muted-foreground"
                  >
                    New since you last looked
                  </li>
                ) : null}
                <TimelineItem item={item} />
              </Fragment>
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
      {canPark ? (
        <Section title="Come back to this">
          {parked.length > 0 ? (
            <ul className="mb-4 space-y-2">
              {parked.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 text-sm">
                  <span>
                    {item.note}
                    <span className="block text-xs text-muted-foreground">
                      {item.status === 'due' ? 'Due now' : `Waiting: ${item.trigger}`}
                    </span>
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={parkedDone.isPending}
                    onClick={() => parkedDone.mutate({ params: { id: item.id } })}
                  >
                    Done
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
          <SchemaForm<SessionPark>
            key={parkDraft}
            schema={SessionParkSchema}
            submitLabel="Park"
            submitting={park.isPending}
            toast={false}
            help={PARK_HELP}
            defaultValues={{ trigger: 'session_idle' }}
            error={park.isError}
            serverError={park.error}
            onSubmit={(body) => park.mutate({ params: { id: sessionId }, body })}
          />
        </Section>
      ) : null}
    </RecordView>
  );
}
