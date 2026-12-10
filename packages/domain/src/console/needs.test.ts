import { describe, expect, it } from 'vitest';
import type { AgentSession } from '@app/shared/agentSession/agentSession.schemas.js';
import { buildNeeds, type ParkedNote } from './needs.js';

const at = (minute: number) => new Date(2026, 11, 11, 9, minute);
const today = new Date(2026, 11, 11);

const session = (id: number, patch: Partial<AgentSession>): AgentSession =>
  ({
    id,
    title: `s${id}`,
    state: 'idle',
    needs: 'nothing',
    needsNote: null,
    needsSince: null,
    updatedAt: at(0),
    ...patch,
  }) as AgentSession;

const parked = (id: number, patch: Partial<ParkedNote>): ParkedNote => ({
  id,
  session_id: 1,
  note: 'look again',
  trigger: 'session_idle',
  status: 'waiting',
  dueAt: null,
  createdAt: at(0),
  ...patch,
});

describe('buildNeeds', () => {
  it('leaves out sessions that want nothing, and ended ones', () => {
    const needs = buildNeeds(
      [session(1, {}), session(2, { needs: 'question', state: 'ended' })],
      [],
      today,
    );
    expect(needs).toEqual([]);
  });

  it('puts blocked before waiting before parked, whatever their ages', () => {
    const needs = buildNeeds(
      [
        session(1, { needs: 'question', needsSince: at(1) }),
        session(2, { needs: 'permission', needsSince: at(30) }),
      ],
      [parked(7, { status: 'due', dueAt: at(0) })],
      today,
    );
    expect(needs.map((n) => n.key)).toEqual(['s2', 's1', 'p7']);
  });

  it('orders a class by longest waiting first', () => {
    const needs = buildNeeds(
      [
        session(1, { needs: 'failure', needsSince: at(20) }),
        session(2, { needs: 'question', needsSince: at(5) }),
      ],
      [],
      today,
    );
    expect(needs.map((n) => n.key)).toEqual(['s2', 's1']);
  });

  it('holds a parked note back until its trigger has happened', () => {
    expect(buildNeeds([session(1, {})], [parked(7, {})], today)).toEqual([]);
    expect(
      buildNeeds([session(1, {})], [parked(7, { status: 'due', dueAt: at(3) })], today),
    ).toHaveLength(1);
  });

  it('brings a next-day note back once the day has turned', () => {
    const yesterday = new Date(2026, 11, 10, 17, 0);
    const sameDay = buildNeeds([session(1, {})], [parked(7, { trigger: 'next_day' })], today);
    const nextDay = buildNeeds(
      [session(1, {})],
      [parked(8, { trigger: 'next_day', createdAt: yesterday })],
      today,
    );
    expect(sameDay).toEqual([]);
    expect(nextDay.map((n) => n.key)).toEqual(['p8']);
  });

  it('drops a parked note that is done', () => {
    expect(
      buildNeeds([session(1, {})], [parked(7, { status: 'done', dueAt: at(1) })], today),
    ).toEqual([]);
  });
});
