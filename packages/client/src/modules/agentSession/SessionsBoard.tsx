import { Link } from 'react-router';
import type { AgentSession } from '@app/shared/agentSession/agentSession.schemas.js';
import { formatWhen } from '../../ui/RecordView.js';
import { useLiveInvalidate } from '../../ui/useLiveInvalidate.js';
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

export function SessionsBoard() {
  useLiveInvalidate(null, CONSOLE_EVENTS, CONSOLE_KEYS);
  const live = agentSessionApi.live.useQuery({ queryKey: [...CONSOLE_KEY, 'sessions'] });

  if (live.isPending) return <p>Loading…</p>;
  if (live.isError || live.data.status !== 200) return <p>Could not load sessions.</p>;
  const sessions = live.data.body as AgentSession[];

  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Sessions</h1>
        <p className="text-sm text-muted-foreground">
          {sessions.length === 0
            ? 'No sessions are running.'
            : `${sessions.length} running. This list updates by itself.`}
        </p>
      </header>
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {sessions.map((session) => (
          <li key={session.id}>
            <Link
              to={`/sessions/${session.id}`}
              className="block h-full rounded-lg border bg-card p-4 transition-colors hover:bg-accent/40"
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="min-w-0 truncate font-medium">{session.title}</h2>
                <StatePill state={session.state} />
              </div>
              <p className="mt-1 truncate text-xs text-muted-foreground" title={session.cwd}>
                {session.cwd || 'No folder reported'}
              </p>
              <p className="mt-3 line-clamp-3 min-h-[3.75rem] text-sm">
                {session.lastMessage ?? (
                  <span className="text-muted-foreground">Nothing said yet.</span>
                )}
              </p>
              <p className="mt-3 text-xs text-muted-foreground">
                {LAUNCH_LABEL[session.launch]}
                {session.lastSeenAt ? ` · last heard from ${formatWhen(session.lastSeenAt)}` : ''}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
