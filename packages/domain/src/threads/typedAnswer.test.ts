import { describe, expect, it } from 'vitest';
import {
  alreadyAnswered,
  asksSomething,
  looksLikeAnswers,
  type OpenQuestion,
  routeTyped,
} from './typedAnswer.js';

const q = (id: number, over: Partial<OpenQuestion> = {}): OpenQuestion => ({
  id,
  where: null,
  question: `Question ${id}?`,
  options: [{ label: 'Yes' }, { label: 'No' }, { label: 'Later' }],
  settle: false,
  ...over,
});

describe('a line typed where questions wait', () => {
  it('answers the only question: a number picks its option, words answer in words', () => {
    expect(routeTyped('1', [q(7)])).toEqual({ to: 7, option: 1 });
    expect(routeTyped('2: but only on test', [q(7)])).toEqual({
      to: 7,
      option: 2,
      text: 'but only on test',
    });
    expect(routeTyped('accept it all', [q(7)])).toEqual({ to: 7, text: 'accept it all' });
    expect(routeTyped('9', [q(7)])).toEqual({ to: 7, text: '9' });
  });

  it('gives built work the whole line, its piece numbers and all', () => {
    expect(routeTyped('1: deliver it\n2: hold', [q(4, { settle: true })])).toEqual({
      to: 4,
      text: '1: deliver it\n2: hold',
    });
  });

  it('with several open, answers question N, and lists them otherwise', () => {
    const open = [q(7), q(9, { where: 'Data plan' }), q(10)];
    expect(routeTyped('2: 1', open)).toEqual({ to: 9, option: 1 });
    expect(routeTyped('3: not now', open)).toEqual({ to: 10, text: 'not now' });
    const listed = routeTyped('1', open);
    expect('list' in listed && listed.list).toContain('3 questions are waiting on you here');
    expect('list' in listed && listed.list).toContain('2. (in "Data plan") Question 9?');
    expect('list' in listed && listed.list).toContain('    1. Yes');
    expect('list' in routeTyped('4: yes', open)).toBe(true);
    expect('list' in routeTyped('yes', open)).toBe(true);
  });

  // Thread 205, 2026-12-28: these lines were swallowed or sent on.
  it('never takes a question for an answer: it is passed on with a reminder', () => {
    const open = [q(18), q(19, { where: 'Bring mobile repo onto the commands' })];
    const asked = routeTyped('where woul i find the android app id?', open);
    expect('pass' in asked && asked.pass).toContain('2 questions still wait on you here');
    const one = routeTyped('what does option 2 do?', [q(7)]);
    expect('pass' in one && one.pass).toContain('A question still waits on you here: Question 7?');
    expect('pass' in routeTyped('add the android id to the runbook too', open)).toBe(true);
    expect(routeTyped('do it', [q(7)])).toEqual({ to: 7, text: 'do it' });
  });

  it('answers several in one line', () => {
    const open = [q(18), q(19)];
    expect(routeTyped('1: 2, 2: 1', open)).toEqual({
      many: [
        { to: 18, option: 2 },
        { to: 19, option: 1 },
      ],
    });
    expect(routeTyped('1: 3\n2: only on test', open)).toEqual({
      many: [
        { to: 18, option: 3 },
        { to: 19, text: 'only on test' },
      ],
    });
  });

  it('knows a line of answers typed from an old list, and says they are done', () => {
    expect(looksLikeAnswers('1: 2, 2: 1')).toBe(true);
    expect(looksLikeAnswers('2')).toBe(true);
    expect(looksLikeAnswers('merge it')).toBe(false);
    expect(asksSomething('which one is live?')).toBe(true);
    const said = alreadyAnswered([
      { where: null, question: 'Ready to merge?', answer: 'Merge, do not deploy yet', at: '14:20' },
      {
        where: 'Mobile',
        question: 'Which app id?',
        answer: 'Android com.emagineer.app',
        at: '14:21',
      },
    ]);
    expect(said).toContain('Those are already answered (2)');
    expect(said).toContain('2. (in "Mobile") Which app id?');
    expect(said).toContain('You answered "Merge, do not deploy yet" at 14:20.');
  });

  it('answers the one real ask when the others are closing-words questions here (thread 226)', () => {
    const approve = q(31, { question: 'Approve the v2 video script?', options: [] });
    const closing = q(32, {
      question: 'For filming I will need your phone',
      options: [],
      fromReply: true,
    });
    const feedback = 'agreed, use whichever branches work best; use 30277';
    expect(routeTyped(feedback, [approve, closing])).toEqual({ to: 31, text: feedback });
    // A closing-words question in a thread below does not give way: the line is passed on.
    const below = { ...closing, where: 'Filming' };
    expect(routeTyped(feedback, [approve, below])).toHaveProperty('pass');
    // Still never taken for an answer when it asks something.
    expect(routeTyped('what happens next?', [approve, closing])).toHaveProperty('pass');
  });
});
