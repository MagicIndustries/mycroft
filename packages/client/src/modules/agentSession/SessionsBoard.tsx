import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { agentSessionCapabilities as caps } from '@app/shared/agentSession/agentSession.capabilities.js';
import type {
  Board,
  BoardSession,
  NeedItem,
} from '@app/shared/agentSession/agentSession.schemas.js';
import type { Project } from '@app/shared/project/project.schemas.js';
import { Button } from '../../components/ui/button.js';
import { cn } from '../../lib/utils.js';
import { tsr } from '../../tsr.js';
import { Pill } from '../../ui/RecordView.js';
import { useLiveInvalidate } from '../../ui/useLiveInvalidate.js';
import { useCan } from '../auth/Guarded.js';
import { agentSessionApi } from './agentSession.api.js';
import {
  CONSOLE_EVENTS,
  CONSOLE_KEY,
  CONSOLE_KEYS,
  LAUNCH_LABEL,
  NEED_CLASS_LABEL,
  NeedsPill,
  StatePill,
  elapsed,
  factsOf,
  gitLine,
  leftOff,
  stateFor,
  useNow,
} from './sessionDisplay.js';

// The console's front page, kept current by server push.
//
// Two things on it follow different rules, on purpose. The board below is a
// fixed map: a session is filed by the name, project and task its owner gave
// it, sits where it first appeared, and never moves, renames or re-sorts
// itself; what changes is what the card says. The queue at the top is the one
// place that is sorted, and it holds only what is waiting on the operator.

const OTHER = 'No project';
const DENSITY_KEY = 'mycroft.board.density';
type Density = 'comfortable' | 'compact';

function readDensity(): Density {
  try {
    return localStorage.getItem(DENSITY_KEY) === 'compact' ? 'compact' : 'comfortable';
  } catch {
    return 'comfortable';
  }
}

/** Has something happened in this session since this person last opened it? */
function isNew(session: BoardSession): boolean {
  const changed = new Date(session.stateSince ?? session.createdAt);
  return session.seenAt === null || changed > new Date(session.seenAt);
}

function NeedRow({ item, first, now }: { item: NeedItem; first: boolean; now: Date }) {
  const canPark = useCan(caps.park);
  const done = agentSessionApi.parkedDone.useMutation();
  const kind = NEED_CLASS_LABEL[item.class];
  return (
    <li className="flex items-start justify-between gap-3 rounded-lg border bg-card p-3">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <Pill tone={kind.tone}>{kind.label}</Pill>
          <Link
            className="font-medium underline-offset-2 hover:underline"
            to={`/sessions/${item.session_id}`}
          >
            {item.title}
          </Link>
          {first ? <span className="text-xs text-muted-foreground">Suggested next</span> : null}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {item.reason} · waiting {elapsed(item.since, now)}
        </p>
        {item.detail ? <p className="mt-1 line-clamp-2 text-sm">{item.detail}</p> : null}
      </div>
      {item.parked_id !== null && canPark ? (
        <Button
          variant="outline"
          size="sm"
          disabled={done.isPending}
          onClick={() => item.parked_id !== null && done.mutate({ params: { id: item.parked_id } })}
        >
          Done
        </Button>
      ) : null}
    </li>
  );
}

function SessionCard({
  session,
  density,
  now,
}: {
  session: BoardSession;
  density: Density;
  now: Date;
}) {
  const canEnd = useCan(caps.end);
  const archive = agentSessionApi.archive.useMutation();
  const ended = session.state === 'ended';
  const line = leftOff(session);
  const git = gitLine(factsOf(session));
  return (
    <div
      className={cn('flex h-full flex-col rounded-lg border bg-card p-4', ended && 'opacity-60')}
    >
      <Link to={`/sessions/${session.id}`} className="block min-w-0 flex-1 hover:opacity-80">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 truncate font-medium">{session.title}</h3>
          <StatePill state={session.state} />
        </div>
        {session.task ? <p className="mt-1 truncate text-sm">{session.task}</p> : null}
        <p className="mt-1 text-xs text-muted-foreground">
          {stateFor(session, now)}
          {isNew(session) && !ended ? ' · changed since you looked' : ''}
        </p>
        {session.needs !== 'nothing' && !ended ? (
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <NeedsPill needs={session.needs} />
            {session.needsNote ? <span className="line-clamp-2">{session.needsNote}</span> : null}
          </p>
        ) : null}
        {line ? (
          <p className="mt-2 text-sm">
            <span className="text-xs text-muted-foreground">Left off: </span>
            <span className={density === 'compact' ? 'line-clamp-1' : 'line-clamp-3'}>{line}</span>
          </p>
        ) : density === 'comfortable' ? (
          <p className="mt-2 text-sm text-muted-foreground">Nothing said yet.</p>
        ) : null}
      </Link>
      <p className="mt-3 truncate text-xs text-muted-foreground" title={session.cwd}>
        {LAUNCH_LABEL[session.launch]}
        {session.model ? ` · ${session.model}` : ''}
        {git ? ` · ${git}` : ''}
      </p>
      {density === 'comfortable' ? (
        <p className="truncate text-xs text-muted-foreground" title={session.cwd}>
          {session.cwd || 'No folder reported'}
        </p>
      ) : null}
      {ended && canEnd ? (
        <div className="mt-3">
          <Button
            variant="outline"
            size="sm"
            disabled={archive.isPending}
            onClick={() => archive.mutate({ params: { id: session.id } })}
          >
            Archive
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function SessionsBoard() {
  const navigate = useNavigate();
  const canStart = useCan(caps.start);
  const now = useNow();
  const [density, setDensity] = useState<Density>(readDensity);
  useLiveInvalidate(null, CONSOLE_EVENTS, CONSOLE_KEYS);
  const board = agentSessionApi.board.useQuery({ queryKey: [...CONSOLE_KEY, 'board'] });
  const projectList = tsr.projects.list.useQuery({
    queryKey: ['projects', 'all'],
    queryData: { query: { page: 1, pageSize: 200, sortBy: 'id', sortDir: 'asc' } },
  });

  if (board.isPending) return <p>Loading…</p>;
  if (board.isError || board.data.status !== 200) return <p>Could not load sessions.</p>;
  const { sessions, needs } = board.data.body as Board;
  const projects =
    projectList.data?.status === 200 ? (projectList.data.body.items as Project[]) : [];

  // Projects in the order they were made, then the sessions with none. Within a
  // project, sessions keep the order the server gives: their fixed positions.
  const nameOf = (session: BoardSession) =>
    projects.find((p) => p.id === session.project_id)?.name ?? OTHER;
  const names = [...projects.map((p) => p.name), OTHER].filter((name) =>
    sessions.some((s) => nameOf(s) === name),
  );
  const running = sessions.filter((s) => s.state !== 'ended');
  const changed = running.filter(isNew);

  const toggleDensity = () => {
    const next: Density = density === 'compact' ? 'comfortable' : 'compact';
    setDensity(next);
    try {
      localStorage.setItem(DENSITY_KEY, next);
    } catch {
      // The choice simply does not outlive this page.
    }
  };

  return (
    <section className="space-y-8">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Sessions</h1>
          <p className="text-sm text-muted-foreground">
            {running.length} running · {needs.length} need you · {changed.length} changed since you
            looked
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void navigate('/sessions/handover')}>
            Handover view
          </Button>
          <Button variant="outline" size="sm" onClick={toggleDensity}>
            {density === 'compact' ? 'Comfortable' : 'Compact'}
          </Button>
          {canStart ? (
            <Button onClick={() => void navigate('/sessions/new')}>Start a session</Button>
          ) : null}
        </div>
      </header>

      <section className="space-y-3" aria-label="Needs you">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Needs you
        </h2>
        {needs.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nothing is waiting on you. Sessions that are blocked, ask a question or fail show up
            here, and so do notes you park once their moment comes.
          </p>
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              Ordered by what is blocked on you, then what is waiting on you, then what you parked;
              longest waiting first within each.
            </p>
            <ol className="space-y-2">
              {needs.map((item, index) => (
                <NeedRow key={item.key} item={item} first={index === 0} now={now} />
              ))}
            </ol>
          </>
        )}
      </section>

      {names.map((name) => (
        <section key={name} className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            {name}
          </h2>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {sessions
              .filter((s) => nameOf(s) === name)
              .map((session) => (
                <li key={session.id}>
                  <SessionCard session={session} density={density} now={now} />
                </li>
              ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
