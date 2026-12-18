import { Link } from 'react-router';
import { agentSessionCapabilities as caps } from '@app/shared/agentSession/agentSession.capabilities.js';
import type { Board } from '@app/shared/agentSession/agentSession.schemas.js';
import { cn } from '../../lib/utils.js';
import { useLiveInvalidate } from '../../ui/useLiveInvalidate.js';
import { useCan } from '../auth/Guarded.js';
import { agentSessionApi } from './agentSession.api.js';
import { CONSOLE_EVENTS, CONSOLE_KEY, CONSOLE_KEYS, elapsed, useNow } from './sessionDisplay.js';

// The queue's size and its oldest wait, in the shell header on every screen.
// This is the console's one standing signal: it does not pop up, sound or
// move, it is simply always in the same place, so deep in one session the
// cost of staying there is visible at a glance and nothing has to interrupt.

function Count() {
  const now = useNow();
  useLiveInvalidate(null, CONSOLE_EVENTS, CONSOLE_KEYS);
  const board = agentSessionApi.board.useQuery({ queryKey: [...CONSOLE_KEY, 'board'] });
  if (board.data?.status !== 200) return null;
  const { needs, sessions } = board.data.body as Board;
  // Straight to the thread of the first thing waiting, where it is marked; the
  // board when that session works for no thread.
  const thread = sessions.find((s) => s.id === needs[0]?.session_id)?.thread_id ?? null;
  const oldest = needs.reduce<Date | null>(
    (first, n) => (first === null || new Date(n.since) < first ? new Date(n.since) : first),
    null,
  );
  return (
    <Link
      to={thread === null ? '/sessions' : `/console?t=${thread}&need=1`}
      className={cn(
        'rounded-md border px-2 py-1 text-xs',
        needs.length > 0 ? 'border-warning/60 font-medium' : 'text-muted-foreground',
      )}
    >
      {needs.length === 0
        ? 'Nothing needs you'
        : `${needs.length} need${needs.length === 1 ? 's' : ''} you · oldest ${elapsed(oldest, now)}`}
    </Link>
  );
}

export function NeedsCount() {
  return useCan(caps.read) ? <Count /> : null;
}
