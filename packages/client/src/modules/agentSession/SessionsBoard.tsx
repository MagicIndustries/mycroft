import { Link, useNavigate } from 'react-router';
import { agentSessionCapabilities as caps } from '@app/shared/agentSession/agentSession.capabilities.js';
import type { AgentSession } from '@app/shared/agentSession/agentSession.schemas.js';
import type { Project } from '@app/shared/project/project.schemas.js';
import { Button } from '../../components/ui/button.js';
import { tsr } from '../../tsr.js';
import { formatWhen } from '../../ui/RecordView.js';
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

// The console's front page: every session that has not ended, on every
// machine, kept current by server push rather than by refreshing.
//
// A session is filed by what its owner said it is: its name, its project and
// its task. Those are stored on the session and nothing here is worked out
// from the folder, branch or worktree it is in, so a card does not move or
// rename itself while the work goes on. The folder is shown as a detail.

const OTHER = 'No project';

function projectFor(session: AgentSession, projects: Project[]): string {
  return projects.find((p) => p.id === session.project_id)?.name ?? OTHER;
}

function SessionCard({ session }: { session: AgentSession }) {
  return (
    <Link
      to={`/sessions/${session.id}`}
      className="block h-full rounded-lg border bg-card p-4 transition-colors hover:bg-accent/40"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 truncate font-medium">{session.title}</h3>
        <StatePill state={session.state} />
      </div>
      {session.task ? <p className="mt-1 truncate text-sm">{session.task}</p> : null}
      <p className="mt-1 truncate text-xs text-muted-foreground" title={session.cwd}>
        {session.cwd || 'No folder reported'}
      </p>
      <p className="mt-3 line-clamp-3 min-h-[3.75rem] text-sm">
        {session.lastMessage ?? <span className="text-muted-foreground">Nothing said yet.</span>}
      </p>
      <p className="mt-3 text-xs text-muted-foreground">
        {LAUNCH_LABEL[session.launch]}
        {session.model ? ` · ${session.model}` : ''}
        {session.lastSeenAt ? ` · last heard from ${formatWhen(session.lastSeenAt)}` : ''}
      </p>
    </Link>
  );
}

export function SessionsBoard() {
  const navigate = useNavigate();
  const canStart = useCan(caps.start);
  useLiveInvalidate(null, CONSOLE_EVENTS, CONSOLE_KEYS);
  const live = agentSessionApi.live.useQuery({ queryKey: [...CONSOLE_KEY, 'sessions'] });
  const projectList = tsr.projects.list.useQuery({
    queryKey: ['projects', 'all'],
    queryData: { query: { page: 1, pageSize: 200, sortBy: 'id', sortDir: 'asc' } },
  });

  if (live.isPending) return <p>Loading…</p>;
  if (live.isError || live.data.status !== 200) return <p>Could not load sessions.</p>;
  const sessions = live.data.body as AgentSession[];
  const projects =
    projectList.data?.status === 200 ? (projectList.data.body.items as Project[]) : [];

  const groups = new Map<string, AgentSession[]>();
  for (const session of sessions) {
    const name = projectFor(session, projects);
    groups.set(name, [...(groups.get(name) ?? []), session]);
  }
  const names = [...groups.keys()].sort((a, b) =>
    a === OTHER ? 1 : b === OTHER ? -1 : a.localeCompare(b),
  );

  return (
    <section className="space-y-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Sessions</h1>
          <p className="text-sm text-muted-foreground">
            {sessions.length === 0
              ? 'No sessions are running.'
              : `${sessions.length} running. This list updates by itself.`}
          </p>
        </div>
        {canStart ? (
          <Button onClick={() => void navigate('/sessions/new')}>Start a session</Button>
        ) : null}
      </header>
      {names.map((name) => (
        <section key={name} className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            {name}
          </h2>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {(groups.get(name) ?? []).map((session) => (
              <li key={session.id}>
                <SessionCard session={session} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
