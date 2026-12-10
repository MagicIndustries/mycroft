import { useEffect, useState } from 'react';
import type {
  AgentSessionNeeds,
  AgentSessionState,
} from '@app/shared/agentSession/agentSession.constants.js';
import {
  HandoverFactsSchema,
  type AgentSession,
  type HandoverFacts,
  type NeedClass,
} from '@app/shared/agentSession/agentSession.schemas.js';
import { Pill, type PillTone } from '../../ui/RecordView.js';

// How a session reads to a person, in one place for both console screens.
//
// The visual rule: status is quiet and a call on the operator is not. A state
// is a shape and a word in a neutral tone; colour is kept for the things that
// need a person, so a coloured mark anywhere on the console means exactly
// that. Nothing here moves or blinks.

const STATE: Record<AgentSessionState, { label: string; shape: string }> = {
  working: { label: 'Working', shape: '●' },
  held: { label: 'Waiting for a reply', shape: '◐' },
  idle: { label: 'Idle', shape: '○' },
  ended: { label: 'Ended', shape: '■' },
};

export function StatePill({ state }: { state: AgentSessionState }) {
  return (
    <Pill tone="muted">
      <span aria-hidden="true">{STATE[state].shape}</span> {STATE[state].label}
    </Pill>
  );
}

const NEEDS: Record<Exclude<AgentSessionNeeds, 'nothing'>, { label: string; tone: PillTone }> = {
  permission: { label: 'Blocked: needs your permission', tone: 'destructive' },
  question: { label: 'Asked you a question', tone: 'warning' },
  failure: { label: 'Last turn failed', tone: 'warning' },
};

export function NeedsPill({ needs }: { needs: AgentSessionNeeds }) {
  if (needs === 'nothing') return null;
  return <Pill tone={NEEDS[needs].tone}>{NEEDS[needs].label}</Pill>;
}

export const NEED_CLASS_LABEL: Record<NeedClass, { label: string; tone: PillTone }> = {
  blocked: { label: 'Blocked on you', tone: 'destructive' },
  waiting: { label: 'Waiting on you', tone: 'warning' },
  parked: { label: 'You parked this', tone: 'primary' },
};

export const LAUNCH_LABEL = {
  background: 'Started by Mycroft',
  interactive: 'Started in a terminal',
  unknown: 'Unknown start',
} as const;

/** The current time, refreshed once a minute: enough for "idle 40 min" to stay true. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** How long ago, in the largest unit that fits: "under a minute", "40 min", "3 h", "2 d". */
export function elapsed(since: Date | string | null | undefined, now: Date): string | null {
  if (!since) return null;
  const minutes = Math.floor((now.getTime() - new Date(since).getTime()) / 60_000);
  if (minutes < 1) return 'under a minute';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  return `${Math.floor(hours / 24)} d`;
}

/** A session's state and how long it has been in it: "idle 40 min". */
export function stateFor(session: AgentSession, now: Date): string {
  const time = elapsed(session.stateSince, now);
  const label = STATE[session.state].label.toLowerCase();
  return time ? `${label} ${time}` : label;
}

export function factsOf(session: AgentSession): HandoverFacts | null {
  const parsed = HandoverFactsSchema.safeParse(session.handover);
  return parsed.success ? parsed.data : null;
}

/** Where the work stands, in one line: the session's own note, else what it last said. */
export function leftOff(session: AgentSession): string | null {
  return session.note ?? factsOf(session)?.lastSaid ?? null;
}

/** What git says, in one line; null when there is nothing to say. */
export function gitLine(facts: HandoverFacts | null): string | null {
  if (!facts?.branch) return null;
  const parts = [`on ${facts.branch}`];
  if (facts.commits.length > 0)
    parts.push(
      `${facts.commits.length} commit${facts.commits.length === 1 ? '' : 's'} since it started`,
    );
  if (facts.uncommitted) parts.push(`${facts.uncommitted} uncommitted`);
  return parts.join(' · ');
}

// Every console query sits under this key, so one pushed "session changed"
// refreshes whichever console screen is open.
export const CONSOLE_KEY = ['console'] as const;
export const CONSOLE_KEYS = [[...CONSOLE_KEY]];
export const CONSOLE_EVENTS = ['agentSession.changed'];
