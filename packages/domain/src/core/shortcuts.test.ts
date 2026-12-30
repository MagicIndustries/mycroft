import { describe, expect, it } from 'vitest';
import type { CoreRecord } from './context.js';
import {
  haltText,
  lastWasRestart,
  readChoice,
  mergeNumber,
  readShortcut,
  statusText,
  undoText,
} from './shortcuts.js';

const record: CoreRecord = {
  title: 'Klik pictures',
  brief: { summary: 'Rework how the hub shows Klik pictures.', wants: 'A list.' },
  amendments: ['A list, not a grid.'],
  items: [],
  questions: [],
  turns: [],
};

describe("the core's shortcuts", () => {
  it('knows a status question that asks for nothing else', () => {
    expect(readShortcut('where are we')).toBe('status');
    expect(readShortcut('status?')).toBe('status');
    expect(readShortcut('where are we, and should we use a grid?')).toBeNull();
  });

  it('takes a bare "merge it" as a merge, and leaves a line that asks for more to the model', () => {
    for (const line of [
      'merge',
      'merge it',
      'Merge it now.',
      'please merge the pull request',
      'merge 649',
      'merge PR #649 please',
    ])
      expect(readShortcut(line)).toBe('merge');
    expect(mergeNumber('merge 649')).toBe(649);
    expect(mergeNumber('merge pull request #12 now')).toBe(12);
    expect(mergeNumber('merge it')).toBeNull();
    for (const line of [
      'merge 649 and continue',
      'merge it and deploy to test',
      'do not merge it',
      'merge the two lists',
    ])
      expect(readShortcut(line)).not.toBe('merge');
  });

  it('knows stop, hold and go only as the whole line', () => {
    expect(readShortcut('stop')).toBe('stop');
    expect(readShortcut('Stop everything.')).toBe('stop');
    expect(readShortcut('please halt')).toBe('stop');
    expect(readShortcut('hold on')).toBe('hold');
    expect(readShortcut('pause')).toBe('hold');
    expect(readShortcut('go')).toBe('go');
    expect(readShortcut('carry on!')).toBe('go');
    expect(readShortcut('stop using a grid')).toBeNull();
    expect(readShortcut('hold the thumbnails at 200px')).toBeNull();
    expect(readShortcut('go with the list')).toBeNull();
  });

  it('leaves words that may answer a question to the model', () => {
    for (const line of ['go ahead', 'continue', 'cancel', 'yes'])
      expect(readShortcut(line)).toBeNull();
  });

  it('answers the bare words that are a /stop in any other thread', () => {
    expect(readShortcut('stop')).toBe('stop');
    expect(readShortcut('halt')).toBe('stop');
    expect(readShortcut('/stop')).toBe('stop');
    expect(readShortcut('wait')).toBe('hold');
    expect(readShortcut('hold on')).toBe('hold');
    expect(readShortcut('wait, what about the title?')).toBeNull();
    expect(readShortcut('stop, i need to edit that')).toBeNull();
  });

  it('knows undo only as the whole line', () => {
    expect(readShortcut('undo')).toBe('undo');
    expect(readShortcut('Undo that.')).toBe('undo');
    expect(readShortcut('undo the title change')).toBeNull();
  });

  it('says where a thread stands from the brief when no work exists', () => {
    const text = statusText(record);
    expect(text).toContain('Where "Klik pictures" stands');
    expect(text).toContain('Now: no work has been started.');
    expect(text).toContain('What it is: Rework how the hub shows Klik pictures.');
    expect(text).toContain('What you want: A list.');
    expect(text).toContain('- A list, not a grid.');
  });

  it('names where each delivery stands, and that the thread is at work while one is moving', () => {
    const text = statusText({
      ...record,
      items: [{ id: 1, title: 'Build the list', state: 'done', result: 'Built in list.tsx.' }],
      deliveries: ['emagineer-core: pull request #12, checks running'],
      delivering: true,
    });
    expect(text).toContain('Now: I am delivering the finished work.');
    expect(text).toContain('- emagineer-core: pull request #12, checks running');
    // Delivered and at rest: the delivery is still named, and nothing is said to be moving.
    const after = statusText({
      ...record,
      items: [{ id: 1, title: 'Build the list', state: 'done' }],
      deliveries: ['emagineer-core: delivered: pull request #12 into main'],
      delivering: false,
    });
    expect(after).toContain('Now: no work is under way right now.');
    expect(after).toContain('- emagineer-core: delivered: pull request #12 into main');
  });

  it('says so when nothing is on record', () => {
    expect(statusText({ ...record, brief: null, amendments: [] })).toContain(
      'Nothing is on record yet about what this thread is for.',
    );
  });

  it('lists work items by state, with what each came to, and open questions', () => {
    const text = statusText({
      ...record,
      items: [
        { id: 1, title: 'Build the list', state: 'working' },
        { id: 2, title: 'Thumbnails', state: 'needs_operator' },
        { id: 3, title: 'Old grid', state: 'done', result: 'Removed in grid.tsx.' },
        { id: 4, title: 'First go', state: 'set_aside' },
        { id: 5, title: 'Icons', state: 'held', note: 'Held by you.' },
      ],
      questions: ['Which screen first?'],
    });
    expect(text).toContain('Now: 1 piece of work under way, 1 held, 1 waiting on you.');
    expect(text).toContain('| ● working | Build the list |');
    expect(text).toContain('**⚠ waiting on you** | **Thumbnails**');
    expect(text).toContain('| ✓ done | Old grid | Removed in grid.tsx. |');
    expect(text).toContain('| – left out | First go | Set aside; what it had done is kept. |');
    expect(text).toContain('**Icons** | Held by you. |');
    expect(text).toContain('Which screen first?');
  });

  it('says what a stop, hold or go did, in its own words', () => {
    const none = { title: 'Klik pictures', pieces: [] };
    expect(haltText('stop', none)).toBe(
      'Nothing is under way in "Klik pictures", so there is nothing to stop.',
    );
    expect(haltText('hold', none)).toContain('nothing to hold');
    expect(haltText('go', none)).toContain('nothing to set going');
    const one = { title: 'Klik pictures', pieces: ['Build the list'] };
    expect(haltText('stop', one)).toContain('I have stopped the work in "Klik pictures"');
    expect(haltText('stop', one)).toContain('"Build the list"');
    expect(haltText('stop', one)).toContain('until you say "go"');
    expect(haltText('go', one)).toContain('going again: "Build the list"');
    const said = haltText('stop', { title: 'T', pieces: ['a', 'b'] });
    expect(said).toContain('all 2 pieces of work');
    for (const word of ['session', 'agent', 'worker']) expect(said).not.toContain(word);
  });

  it('says what an undo did, or that there was nothing to undo', () => {
    expect(undoText({ undone: null })).toContain('nothing to undo');
    const said = undoText({
      undone: { back: 'Count up', dropped: 'Count down', kept: '/tmp/t9' },
    });
    expect(said).toContain('brought back "Count up"');
    expect(said).toContain('stopped "Count down"');
    expect(said).toContain('kept at /tmp/t9');
  });

  const restart = { action: 'restart_work', reply: 'I have started it again with that change.' };
  const quiet = { action: 'nothing', reply: '' };

  it('undoes straight after a restart, also one done with other steps', () => {
    expect(lastWasRestart([restart])).toBe(true);
    expect(lastWasRestart([{ action: 'pass_note,restart_work', reply: 'Done.' }])).toBe(true);
  });

  it('does not let a turn with nothing said stand between a restart and its undo', () => {
    // A worker's message dealt with in code is put on record with no reply.
    expect(lastWasRestart([restart, quiet])).toBe(true);
    expect(lastWasRestart([restart, quiet, { action: 'take_message', reply: '  ' }])).toBe(true);
  });

  it('has nothing to undo once something else was said, or when nothing was', () => {
    expect(lastWasRestart([restart, { action: 'reply', reply: 'It is half way.' }])).toBe(false);
    expect(lastWasRestart([restart, quiet, { action: 'undo', reply: 'Undone.' }])).toBe(false);
    expect(lastWasRestart([quiet])).toBe(false);
    expect(lastWasRestart([])).toBe(false);
  });
});

describe('a choice picked by its number', () => {
  it('takes a number alone, in the forms it is typed', () => {
    for (const line of ['2', ' 2 ', '2.', '2)', '#2', 'option 2', 'Choice 2', 'number 2'])
      expect(readChoice(line, 3)).toBe(2);
  });

  it('leaves anything with more words to be read, and a number with no such choice', () => {
    for (const line of ['2 but only to 30', 'the second one', 'yes', 'what does 2 mean?', '12'])
      expect(readChoice(line, 3)).toBeNull();
    expect(readChoice('4', 3)).toBeNull();
    expect(readChoice('0', 3)).toBeNull();
    expect(readChoice('1', 0)).toBeNull();
  });
});
