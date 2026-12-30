import { describe, expect, it } from 'vitest';
import { closes, isNo, isYes, question, readAnswer, type GeneralThread } from './generalLine.js';

const thread = (id: number, title: string): GeneralThread => ({
  id,
  title,
  state: 'idle',
  pinned: false,
  parent: null,
  project: null,
  now: null,
});
const threads = [thread(4, 'Brick room names'), thread(9, 'Deploy the hub')];

describe('a line typed to Mycroft with no thread in focus', () => {
  it('starts a thread when the answer is not well formed', () => {
    expect(readAnswer(undefined, threads)).toEqual({ kind: 'work' });
    expect(readAnswer({ kind: 'question', reply: '' }, threads)).toEqual({ kind: 'work' });
  });
  it('keeps only commands for a thread it was given, in the console language', () => {
    expect(
      readAnswer(
        {
          kind: 'console',
          reply: 'Pinning it.',
          lines: ['@4 /pin', '@77 /done', 'rm -rf', '@9 /pin x'],
        },
        threads,
      ),
    ).toEqual({ kind: 'console', reply: 'Pinning it.', lines: ['@4 /pin'] });
  });
  it('falls back to its reply when no command is left', () => {
    expect(
      readAnswer({ kind: 'console', reply: 'Which thread?', lines: ['@77 /pin'] }, threads),
    ).toEqual({ kind: 'question', reply: 'Which thread?' });
  });
  it('knows which commands close a thread, and a bare yes', () => {
    expect(closes('@4 /done')).toBe(true);
    expect(closes('@4 /done anyway')).toBe(true);
    expect(closes('@4 /close')).toBe(true);
    expect(closes('@4 /pin')).toBe(false);
    expect(isYes(' Yes. ')).toBe(true);
    expect(isYes('yes and also rename it')).toBe(false);
    expect(isNo('no, leave it')).toBe(true);
    expect(isNo('no need to test the widgets')).toBe(false);
  });
  it('shows the model the threads as data', () => {
    expect(question({ text: 'pin the "hub" one', threads, earlier: [] })).toContain(
      '<thread n="9" state="idle">Deploy the hub</thread>',
    );
  });
});
