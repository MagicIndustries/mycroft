import { describe, expect, it } from 'vitest';
import { needsList } from './needsList.js';

const at = (m: number) => new Date(Date.UTC(2026, 11, 22, 9, m));
const card = (id: number, over: Record<string, unknown> = {}) => ({
  id,
  title: `thread ${id}`,
  state: 'needs_you' as const,
  needs: [],
  blocked: null,
  attention: null,
  parent_id: null,
  activeAt: at(id),
  ...over,
});
const need = (key: string, since: Date) => ({
  key,
  class: 'waiting' as const,
  session_id: 1,
  title: 's',
  reason: 'Asked for a deployment that waits for your yes',
  detail: 'main to prod',
  since,
  parked_id: null,
  approval_id: null,
  access_id: null,
  work_id: null,
  proposal_id: null,
  deploy_id: 4,
});
const question = (id: number, thread_id: number, createdAt: Date) => ({
  thread_id,
  createdAt,
  view: {
    id,
    question: 'Which one?',
    options: [{ label: 'A' }, { label: 'B' }],
    recommended: null,
    blocking: false,
    status: 'open' as const,
    answer: null,
    outcome: null,
  },
});

describe('needsList', () => {
  it('lists needs, questions, held threads and notices, oldest first', () => {
    const items = needsList(
      [
        card(1, { needs: [need('d4', at(30))] }),
        card(2, { blocked: 'Asks you: Which one?' }),
        card(3, { blocked: 'Look at the build', attention: 'Look at the build' }),
      ],
      [question(7, 2, at(10))],
      [{ id: 9, title: 'Room for more work', body: 'There is room', createdAt: at(1) }],
    );
    expect(items.map((i) => [i.kind, i.thread_id])).toEqual([
      ['notice', null],
      ['held', 3],
      ['question', 2],
      ['need', 1],
    ]);
    expect(items.find((i) => i.kind === 'held')?.reason).toBe('Mycroft wants you to look at this');
  });

  it('shows a child question once, in the child, not again in its parent', () => {
    const items = needsList(
      [
        card(1, { blocked: 'Asks you: Which one?' }),
        card(2, { parent_id: 1, blocked: 'Asks you: Which one?' }),
      ],
      [question(7, 2, at(10))],
      [],
    );
    expect(items.map((i) => i.key)).toEqual(['q7']);
  });

  it('leaves out threads that do not need the operator', () => {
    expect(needsList([card(1, { state: 'running', blocked: 'x' })], [], [])).toEqual([]);
  });
});
