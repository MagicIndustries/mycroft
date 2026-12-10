import { Link } from 'react-router';
import type { Board, BoardSession } from '@app/shared/agentSession/agentSession.schemas.js';
import type { Project } from '@app/shared/project/project.schemas.js';
import { tsr } from '../../tsr.js';
import { useLiveInvalidate } from '../../ui/useLiveInvalidate.js';
import { agentSessionApi } from './agentSession.api.js';
import {
  CONSOLE_EVENTS,
  CONSOLE_KEY,
  CONSOLE_KEYS,
  NeedsPill,
  factsOf,
  gitLine,
  leftOff,
  stateFor,
  useNow,
} from './sessionDisplay.js';

// Every session that has not ended, with its handover written out in full:
// the page to read when stopping for the day and when starting the next one.
// Same sessions, same order as the board; more words per session.

const OTHER = 'No project';

function Row({ session, now }: { session: BoardSession; now: Date }) {
  const facts = factsOf(session);
  const git = gitLine(facts);
  return (
    <li className="rounded-lg border bg-card p-4">
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <Link
          className="font-medium underline-offset-2 hover:underline"
          to={`/sessions/${session.id}`}
        >
          {session.title}
        </Link>
        {session.task ? <span className="text-sm">{session.task}</span> : null}
        <span className="text-xs text-muted-foreground">{stateFor(session, now)}</span>
      </p>
      <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[8rem_1fr]">
        <dt className="text-xs text-muted-foreground">Left off</dt>
        <dd>{leftOff(session) ?? 'Nothing recorded yet.'}</dd>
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
        {facts?.lastAsk ? (
          <>
            <dt className="text-xs text-muted-foreground">Last asked</dt>
            <dd>{facts.lastAsk}</dd>
          </>
        ) : null}
        {git ? (
          <>
            <dt className="text-xs text-muted-foreground">In git</dt>
            <dd>{git}</dd>
          </>
        ) : null}
      </dl>
    </li>
  );
}

export function SessionsHandover() {
  const now = useNow();
  useLiveInvalidate(null, CONSOLE_EVENTS, CONSOLE_KEYS);
  const board = agentSessionApi.board.useQuery({ queryKey: [...CONSOLE_KEY, 'board'] });
  const projectList = tsr.projects.list.useQuery({
    queryKey: ['projects', 'all'],
    queryData: { query: { page: 1, pageSize: 200, sortBy: 'id', sortDir: 'asc' } },
  });
  if (board.isPending) return <p>Loading…</p>;
  if (board.isError || board.data.status !== 200) return <p>Could not load sessions.</p>;
  const sessions = (board.data.body as Board).sessions.filter((s) => s.state !== 'ended');
  const projects =
    projectList.data?.status === 200 ? (projectList.data.body.items as Project[]) : [];
  const nameOf = (session: BoardSession) =>
    projects.find((p) => p.id === session.project_id)?.name ?? OTHER;
  const names = [...projects.map((p) => p.name), OTHER].filter((name) =>
    sessions.some((s) => nameOf(s) === name),
  );

  return (
    <section className="space-y-8">
      <header>
        <p className="text-sm">
          <Link className="underline" to="/sessions">
            Sessions
          </Link>
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">Handover</h1>
        <p className="text-sm text-muted-foreground">
          Where every running session stands, and what each wants from you.
        </p>
      </header>
      {sessions.length === 0 ? (
        <p className="text-sm text-muted-foreground">No sessions are running.</p>
      ) : null}
      {names.map((name) => (
        <section key={name} className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            {name}
          </h2>
          <ul className="space-y-3">
            {sessions
              .filter((s) => nameOf(s) === name)
              .map((session) => (
                <Row key={session.id} session={session} now={now} />
              ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
