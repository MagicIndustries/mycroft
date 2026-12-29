import { describe, expect, it } from 'vitest';
import { type MessageFacts, messageHappened, messageStep, quietUnderstood } from './message.js';

const READY = 'Ready to merge: repo mycroft, branch t9-x, commit abc1234. I may not merge or push.';

const facts = (over: Partial<MessageFacts> = {}): MessageFacts => ({
  text: READY,
  item: { id: 7, title: 'Add the parser', state: 'working', hasResult: false },
  duplicate: false,
  repos: [{ repo: 'mycroft', branch: 't9-x', ahead: 2, uncommitted: 0, delivery: null }],
  ...over,
});

describe('messageStep', () => {
  it('takes a plain "ready to merge" from a piece under way as its result', () => {
    expect(messageStep(facts())).toEqual({ do: 'take_result' });
  });

  it('takes it for a piece that touches no repo', () => {
    expect(messageStep(facts({ text: 'The work is done.', repos: [] }))).toEqual({
      do: 'take_result',
    });
  });

  it('starts nothing for the same words sent again', () => {
    expect(messageStep(facts({ duplicate: true }))).toEqual({ do: 'nothing', why: 'duplicate' });
  });

  it('starts nothing when the piece is already at rest', () => {
    for (const state of ['done', 'set_aside', 'problem', 'held'])
      expect(
        messageStep(facts({ item: { id: 7, title: 'Add the parser', state, hasResult: true } })),
      ).toEqual({ do: 'nothing', why: 'at_rest' });
  });

  it('leaves to the core a "ready" that the repo does not bear out', () => {
    const dirty = [{ repo: 'mycroft', branch: 't9-x', ahead: 2, uncommitted: 3, delivery: null }];
    expect(messageStep(facts({ repos: dirty }))).toEqual({ do: 'ask_core' });
    const empty = [{ repo: 'mycroft', branch: 't9-x', ahead: 0, uncommitted: 0, delivery: null }];
    expect(messageStep(facts({ repos: empty }))).toEqual({ do: 'ask_core' });
  });

  it('leaves to the core anything that does not plainly say finished', () => {
    expect(messageStep(facts({ text: 'Which database should the test use?' }))).toEqual({
      do: 'ask_core',
    });
    expect(
      messageStep(
        facts({
          text: 'I found a bug after I reported.',
          item: { id: 7, title: 'Add the parser', state: 'done', hasResult: true },
        }),
      ),
    ).toEqual({ do: 'ask_core' });
  });
});

describe('messageHappened', () => {
  it('gives the message, the piece and its repo work', () => {
    const text = messageHappened(
      facts({
        repos: [
          {
            repo: 'mycroft',
            branch: 't9-x',
            ahead: 1,
            uncommitted: 2,
            delivery: 'pull request #4, checks running',
          },
        ],
      }),
    );
    expect(text).toContain('"Add the parser" (work item 7)');
    expect(text).toContain(READY);
    expect(text).toContain('under way, with no result handed in');
    expect(text).toContain(
      '- mycroft, branch t9-x: 1 commit beyond where it started, 2 files not committed; delivery: pull request #4, checks running',
    );
  });
});

describe('quietUnderstood', () => {
  it('says what was done about each case', () => {
    expect(quietUnderstood(facts(), { do: 'take_result' })).toContain(
      'took the message as its result',
    );
    expect(quietUnderstood(facts(), { do: 'nothing', why: 'duplicate' })).toContain('same words');
    expect(
      quietUnderstood(
        facts({ item: { id: 7, title: 'Add the parser', state: 'done', hasResult: true } }),
        { do: 'nothing', why: 'at_rest' },
      ),
    ).toContain('already stands as finished');
  });
});
