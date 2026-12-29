import { describe, expect, it } from 'vitest';
import { orderPrompt, readOrder, type WorkOrder, modelNamed } from './order.js';

const order: WorkOrder = {
  title: 'Notes folder',
  ask: 'Make a folder called notes with a file a.txt saying hello.',
  brief: { summary: 'Two small things.', wants: 'A notes folder and a poem.' },
  amendments: ['The poem is about bricks.'],
};
const PLACE = 'You are working in /tmp/t9, a folder Mycroft made for this thread of work.';

describe('the standing permission a worker is told of', () => {
  const standing = {
    until: '2027-01-04T12:59:59.000Z',
    terms: 'Allowed without asking: writing files; committing.\n\nStill ask me: destroying things.',
  };

  it('is left out when none is in force', () => {
    expect(orderPrompt(order, PLACE)).not.toContain('standing permission');
    expect(orderPrompt(order, PLACE, null)).not.toContain('WHAT THE OPERATOR HAS ALREADY ALLOWED');
  });

  it("gives the terms in the operator's words, and when they end", () => {
    const prompt = orderPrompt(order, PLACE, standing);
    expect(prompt).toContain('WHAT THE OPERATOR HAS ALREADY ALLOWED');
    expect(prompt).toContain('in force until 2027-01-04T12:59:59.000Z');
    expect(prompt).toContain(standing.terms);
    expect(prompt).toContain('Do not stop to ask whether you may do something these terms allow');
    expect(prompt.indexOf('THE WORK')).toBeLessThan(prompt.indexOf('WHAT THE OPERATOR HAS'));
    expect(prompt.indexOf('WHAT THE OPERATOR HAS')).toBeLessThan(
      prompt.indexOf('HOW TO HAND IT BACK'),
    );
  });

  it('keeps what is gated gated, and the piece no wider', () => {
    const prompt = orderPrompt(order, PLACE, standing);
    expect(prompt).toContain('What the terms say must not be done, do not do.');
    expect(prompt).toContain('If one is held, it is waiting for the operator');
    expect(prompt).toContain('do not try another way to do the same thing');
    expect(prompt).toContain('They do not widen this piece of work');
    // How the work is handed back is said as it always is.
    expect(prompt).toContain('Do not push, merge or open a pull request');
  });
});

describe('the prompt a worker is started with', () => {
  it('gives the place, the ask and the brief it serves', () => {
    const prompt = orderPrompt(order, PLACE);
    expect(prompt).toContain(PLACE);
    expect(prompt).toContain('THE WORK: Notes folder');
    expect(prompt).toContain('Make a folder called notes with a file a.txt saying hello.');
    expect(prompt).toContain('- What the whole work is: Two small things.');
    expect(prompt).toContain('- What the operator wants from it: A notes folder and a poem.');
    expect(prompt).toContain('  - The poem is about bricks.');
    expect(prompt.indexOf('THE WORK')).toBeLessThan(prompt.indexOf('WHAT THIS IS PART OF'));
  });

  it('says how the work is handed back, and what the worker must not do', () => {
    const prompt = orderPrompt(order, PLACE);
    expect(prompt).toContain('call the mycroft report_result tool once, with kind "result"');
    expect(prompt).toContain('Calling it is the last thing you do');
    expect(prompt).toContain('kind "needs_decision"');
    expect(prompt).toContain('Do not push, merge or open a pull request');
    expect(prompt).toContain("commit your work on the thread's branch");
    expect(prompt).toContain('Mycroft delivers it');
    expect(prompt).toContain('nobody will answer a question while you work');
  });

  it('leaves the brief out when there is none', () => {
    const prompt = orderPrompt({ ...order, brief: null, amendments: [] }, PLACE);
    expect(prompt).not.toContain('WHAT THIS IS PART OF');
    expect(prompt).toContain('HOW TO HAND IT BACK');
  });

  it('puts a change after the ask and says the change wins', () => {
    const prompt = orderPrompt(
      {
        ...order,
        change: 'Call the file b.txt instead.',
        replaces: { title: 'Notes folder', kept: '/tmp/t8', useful: false },
      },
      PLACE,
    );
    expect(prompt).toContain('A CHANGE FROM THE OPERATOR');
    expect(prompt).toContain('the change wins');
    expect(prompt.indexOf('saying hello')).toBeLessThan(prompt.indexOf('Call the file b.txt'));
    expect(prompt).toContain('which was set aside because what is wanted changed');
    expect(prompt).toContain('Its work was kept at /tmp/t8.');
    expect(prompt).toContain('Start afresh: do not carry that attempt on');
  });

  it('points at an earlier attempt worth reading when it stopped on a question', () => {
    const prompt = orderPrompt(
      { ...order, change: 'Use blue.', replaces: { title: 'Notes', kept: null, useful: true } },
      PLACE,
    );
    expect(prompt).toContain('stopped before it was finished');
    expect(prompt).toContain('Read what it left if that helps');
    expect(prompt).not.toContain('Its work was kept at');
  });

  it('tells a worker started again on the same order to look at what is there', () => {
    expect(orderPrompt({ ...order, again: 'ended' }, PLACE)).toContain(
      'An earlier attempt at this ended part way without reporting',
    );
    expect(orderPrompt({ ...order, again: 'held' }, PLACE)).toContain(
      'stopped part way by the operator',
    );
    expect(orderPrompt({ ...order, again: 'undone' }, PLACE)).toContain(
      'has now been brought back',
    );
    expect(orderPrompt(order, PLACE)).not.toContain('carry on from it rather than doing it twice');
  });
});

describe('an order read back from the record', () => {
  it('comes back as it was written', () => {
    const full: WorkOrder = {
      ...order,
      change: 'b.txt',
      replaces: { title: 'Old', kept: '/tmp/t8', useful: true },
      again: 'held',
    };
    expect(readOrder(JSON.parse(JSON.stringify(full)))).toEqual(full);
  });

  it('reads what is missing as empty, never as a failure', () => {
    expect(readOrder(null)).toEqual({ title: '', ask: '', brief: null, amendments: [] });
    expect(readOrder({ title: 'T', ask: 'A', amendments: ['x', 3, ''], again: 'no' })).toEqual({
      title: 'T',
      ask: 'A',
      brief: null,
      amendments: ['x'],
    });
  });
});

describe('where a piece is done, and what it reads first', () => {
  it('says the folder is shared with the other pieces of the same work', () => {
    const prompt = orderPrompt(order, PLACE);
    expect(prompt).toContain('Other pieces of the same work are done in this folder too');
    expect(prompt.indexOf(PLACE)).toBeLessThan(prompt.indexOf('Other pieces'));
  });

  it('names the skills a worker is to read from the library, and not otherwise', () => {
    expect(orderPrompt(order, PLACE)).not.toContain('get_part');
    const prompt = orderPrompt({ ...order, skills: ['tdd', 'code-review'] }, PLACE);
    expect(prompt).toContain('read these skills');
    expect(prompt).toContain('mycroft get_part tool');
    expect(prompt).toContain('tdd, code-review');
  });

  it('keeps scratch and skills when an order is read back', () => {
    const back = readOrder({ ...order, scratch: true, skills: ['tdd', ' ', 7] });
    expect(back.scratch).toBe(true);
    expect(back.skills).toEqual(['tdd']);
    expect(readOrder(order).scratch).toBeUndefined();
    expect(readOrder(order).skills).toBeUndefined();
  });
});

describe('the model, the line and the telling an order carries', () => {
  it('keeps them through the record', () => {
    const full: WorkOrder = { ...order, model: 'haiku', tell: true, line: 42, fix: true };
    expect(readOrder(JSON.parse(JSON.stringify(full)))).toEqual(full);
    // Anything of the wrong shape is left out.
    const read = readOrder({ title: 'T', ask: 'A', model: '', tell: 'yes', line: '4', fix: 1 });
    expect(read).toEqual({ title: 'T', ask: 'A', brief: null, amendments: [] });
  });

  it('finds the model in the catalogue the operator named', () => {
    const catalogue = ['haiku', 'sonnet', 'opus'];
    expect(modelNamed('haiku', catalogue)).toBe('haiku');
    expect(modelNamed('Haiku', catalogue)).toBe('haiku');
    expect(modelNamed('Claude Opus 4', catalogue)).toBe('opus');
    expect(modelNamed('gpt-9', catalogue)).toBeNull();
  });
});
