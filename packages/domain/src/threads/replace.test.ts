import { describe, expect, it } from 'vitest';
import { replaceAt } from '../limits/limits.js';
import { renderPack, type PackFacts } from './replace.js';

const facts = (over: Partial<PackFacts> = {}): PackFacts => ({
  thread: { title: 'Brickieverse: next room', purpose: 'coordinate' },
  replaced: {
    title: 't7-next-room-2',
    contextTokens: 312_000,
    limitName: 'Conversation size before a fresh session',
    limitAmount: 150_000,
  },
  records: ['/home/x/.claude/projects/t7/abc.jsonl'],
  asks: ['add the next room', 'also store its settings'],
  lastSaid: 'Core has reported; the app thread is still open.',
  note: 'waiting on the app thread',
  repos: [
    {
      name: 'emagineer-core',
      branch: 'mycroft/t7-next-room',
      commits: ['a1b2 add room'],
      uncommitted: 2,
    },
  ],
  children: [{ title: 'app: room screen', open: true, waitedOn: true, said: null }],
  questions: [{ question: 'Blue or white?', answer: 'Blue' }],
  decisions: [{ title: 'Rooms live in core', decision: 'Room settings are stored in core.' }],
  ...over,
});

describe('renderPack', () => {
  it('hands over open questions as the new session’s own, apart from answered ones', () => {
    const text = renderPack(
      facts({
        questions: [
          { id: 36, question: 'Which music?', answer: null },
          { id: 35, question: 'Blue or white?', answer: 'Blue' },
        ],
      }),
    );
    expect(text).toContain('### Questions still waiting on the operator: yours now');
    expect(text).toContain('- (question 36) Which music?');
    expect(text).toContain('Do not ask them again.');
    expect(text).toContain('### Questions the operator answered');
    expect(text).toContain('- Blue or white? Answer: Blue');
    expect(renderPack(facts())).not.toContain('yours now');
  });
  it('says the size was the only reason, and that waiting messages are new', () => {
    const none = renderPack(facts());
    expect(none).toContain('The only reason you were started is the size of that conversation.');
    expect(none).not.toContain('never reached it');
    const two = renderPack(facts({ waiting: 2 }));
    expect(two).toContain('2 messages waiting for it never reached it');
    expect(two).toContain('answer them as the operator');
    expect(renderPack(facts({ waiting: 1 }))).toContain(
      'One message waiting for it never reached it',
    );
  });
  it('says why the session was replaced and where the old conversation is', () => {
    const text = renderPack(facts());
    expect(text).toContain('312k tokens');
    expect(text).toContain('(150k)');
    expect(text).toContain('/home/x/.claude/projects/t7/abc.jsonl');
    expect(text).toContain('Do not read it whole');
  });

  it('carries the asks, where it left off, the branch, children, questions and decisions', () => {
    const text = renderPack(facts());
    expect(text).toContain('First: add the next room');
    expect(text).toContain('- also store its settings');
    expect(text).toContain('waiting on the app thread');
    expect(text).toContain('mycroft/t7-next-room, 2 file(s) changed');
    expect(text).toContain('"app: room screen": still open, this thread waits on it');
    expect(text).toContain('Answer: Blue');
    expect(text).toContain('Rooms live in core');
  });

  it('keeps only the latest asks and cuts long ones, saying so', () => {
    const asks = ['first', ...Array.from({ length: 20 }, (_, i) => `ask ${i}`), 'x'.repeat(5_000)];
    const text = renderPack(facts({ asks }));
    expect(text).toContain('earlier asks left out');
    expect(text).not.toContain('- ask 0\n');
    expect(text).toContain('[… cut;');
  });

  it('leaves out parts it has nothing for', () => {
    const text = renderPack(
      facts({
        records: [],
        asks: [],
        lastSaid: null,
        note: null,
        repos: [],
        children: [],
        questions: [],
        decisions: [],
      }),
    );
    expect(text).not.toContain('###');
  });
});

describe('replaceAt', () => {
  const limits = { session_context_tokens: { name: 'size', amount: 150_000 } };
  it('replaces at or past the limit', () => {
    expect(replaceAt(limits, 150_000)).toEqual({ name: 'size', amount: 150_000 });
    expect(replaceAt(limits, 149_999)).toBeNull();
  });
  it('never replaces with no limit or no reading', () => {
    expect(replaceAt({}, 900_000)).toBeNull();
    expect(replaceAt(limits, 0)).toBeNull();
  });
});
