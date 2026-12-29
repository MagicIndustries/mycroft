import { describe, expect, it } from 'vitest';
import { groupHappened, restedUnspoken, telling, type TellingFacts } from './telling.js';

const facts = (over: Partial<TellingFacts> = {}): TellingFacts => ({
  state: 'done',
  findings: false,
  fix: false,
  others: 0,
  group: 1,
  handover: false,
  ...over,
});

describe('telling', () => {
  it('says nothing of a piece that finishes while others of its plan or line are under way', () => {
    expect(telling(facts({ others: 3, group: 4 }))).toBe('quiet');
    expect(telling(facts({ others: 1, group: 4 }))).toBe('quiet');
  });

  it('tells once, for the whole, when the last piece of a plan or line finishes', () => {
    expect(telling(facts({ others: 0, group: 4 }))).toBe('tell_group');
  });

  it('writes one message for four pieces, not four', () => {
    // The trial that set the rule: four small pieces, four messages in two minutes.
    const said = [3, 2, 1, 0].map((others) => telling(facts({ others, group: 4 })));
    expect(said.filter((s) => s !== 'quiet')).toEqual(['tell_group']);
  });

  it('tells a piece by itself as before', () => {
    expect(telling(facts())).toBe('tell');
  });

  it('always tells when something needs the operator or went wrong', () => {
    for (const state of ['problem', 'needs_operator'])
      expect(telling(facts({ state, others: 3, group: 4, fix: true, handover: true }))).toBe(
        'tell',
      );
  });

  it('tells findings the operator asked for at once, whatever else is under way', () => {
    expect(telling(facts({ findings: true, others: 3, group: 4 }))).toBe('tell');
    expect(telling(facts({ findings: true, handover: true }))).toBe('tell');
  });

  it('leaves a fix on the way to delivery to the delivery, and the last piece to the handover', () => {
    expect(telling(facts({ fix: true }))).toBe('quiet');
    expect(telling(facts({ handover: true, group: 4 }))).toBe('quiet');
  });
});

describe('groupHappened', () => {
  it('lists every piece with what it came to, and asks for one message', () => {
    const text = groupHappened('plan', [
      { title: 'One', state: 'done', result: 'Wrote one.txt.' },
      { title: 'Two', state: 'set_aside', result: null },
    ]);
    expect(text).toContain('all 2 pieces');
    expect(text).toContain('- One [done]: Wrote one.txt.');
    expect(text).toContain('- Two [set aside]: (nothing on record)');
    expect(text).toContain('Do not write one message for each piece');
  });
});

describe('restedUnspoken', () => {
  const at = (m: number) => new Date(Date.UTC(2026, 11, 29, 10, m));
  it('is true only when work came to rest after the last thing said', () => {
    expect(restedUnspoken(at(5), at(3))).toBe(true);
    expect(restedUnspoken(at(5), null)).toBe(true);
    expect(restedUnspoken(at(3), at(5))).toBe(false);
    expect(restedUnspoken(null, at(5))).toBe(false);
  });
});
