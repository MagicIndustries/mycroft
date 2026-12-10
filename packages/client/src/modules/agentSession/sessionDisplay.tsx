import type { AgentSessionState } from '@app/shared/agentSession/agentSession.constants.js';
import { Pill, type PillTone } from '../../ui/RecordView.js';

// How a session's state reads to a person, in one place for both console screens.
const STATE: Record<AgentSessionState, { label: string; tone: PillTone }> = {
  working: { label: 'Working', tone: 'primary' },
  held: { label: 'Waiting for a reply', tone: 'warning' },
  idle: { label: 'Idle', tone: 'muted' },
  ended: { label: 'Ended', tone: 'destructive' },
};

export function StatePill({ state }: { state: AgentSessionState }) {
  return <Pill tone={STATE[state].tone}>{STATE[state].label}</Pill>;
}

export const LAUNCH_LABEL = {
  background: 'Started by Mycroft',
  interactive: 'Started in a terminal',
  unknown: 'Unknown start',
} as const;

// Every console query sits under this key, so one pushed "session changed"
// refreshes whichever console screen is open.
export const CONSOLE_KEY = ['console'] as const;
export const CONSOLE_KEYS = [[...CONSOLE_KEY]];
export const CONSOLE_EVENTS = ['agentSession.changed'];
