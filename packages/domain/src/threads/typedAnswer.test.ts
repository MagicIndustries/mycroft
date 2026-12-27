import { describe, expect, it } from 'vitest';
import { type OpenQuestion, routeTyped } from './typedAnswer.js';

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
  });
});
