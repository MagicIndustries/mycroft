import { describe, expect, it } from 'vitest';
import type { NeedsYouItem } from '@app/shared/thread/threadConsole.js';
import { shownOf, typeable } from './NeedsDock.js';

const item = (key: string, over: Partial<NeedsYouItem> = {}): NeedsYouItem => ({
  key,
  kind: 'question',
  thread_id: 1,
  title: 'T',
  reason: 'asks you',
  detail: null,
  since: new Date('2026-12-28T10:00:00Z'),
  need: null,
  question: null,
  notice_id: null,
  ...over,
});

describe('the yellow card', () => {
  it('keeps showing the item chosen while it is still waiting, else the first', () => {
    const items = [item('a'), item('b'), item('c')];
    expect(shownOf(items, 'b')?.key).toBe('b');
    // Answered and gone: the card moves on to the first still waiting.
    expect(shownOf(items, 'z')?.key).toBe('a');
    expect(shownOf(items, null)?.key).toBe('a');
    expect(shownOf([], 'a')).toBeNull();
  });
  it('takes typed words for a question, but not for a permission', () => {
    expect(
      typeable(
        item('q', {
          question: {
            id: 5,
            question: 'Red or green?',
            options: [{ label: 'Red' }, { label: 'Green' }],
            recommended: null,
            blocking: false,
            status: 'open',
            answer: null,
            outcome: null,
          } as unknown as NonNullable<NeedsYouItem['question']>,
        }),
      ),
    ).toBe(true);
    const permission = item('p', {
      kind: 'need',
      need: {
        approval_id: 3,
        access_id: null,
        work_id: null,
        proposal_id: null,
        deploy_id: null,
        parked_id: null,
      } as unknown as NonNullable<NeedsYouItem['need']>,
    });
    expect(typeable(permission)).toBe(false);
  });
});
