import { describe, expect, it } from 'vitest';
import type { CoreRecord } from './context.js';
import { haltText, readShortcut, statusText } from './shortcuts.js';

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
    for (const line of ['go ahead', 'continue', 'cancel', 'wait', 'yes'])
      expect(readShortcut(line)).toBeNull();
  });

  it('says where a thread stands from the brief when no work exists', () => {
    const text = statusText(record);
    expect(text).toContain('Where "Klik pictures" stands');
    expect(text).toContain('Now: no work has been started.');
    expect(text).toContain('What it is: Rework how the hub shows Klik pictures.');
    expect(text).toContain('What you want: A list.');
    expect(text).toContain('- A list, not a grid.');
  });

  it('says so when nothing is on record', () => {
    expect(statusText({ ...record, brief: null, amendments: [] })).toContain(
      'Nothing is on record yet about what this thread is for.',
    );
  });

  it('lists work items by state and open questions', () => {
    const text = statusText({
      ...record,
      items: [
        { title: 'Build the list', state: 'working' },
        { title: 'Thumbnails', state: 'needs_operator' },
        { title: 'Old grid', state: 'done' },
      ],
      questions: ['Which screen first?'],
    });
    expect(text).toContain('Now: 1 piece of work under way.');
    expect(text).toContain('| ● working | Build the list |');
    expect(text).toContain('**⚠ waiting on you** | **Thumbnails**');
    expect(text).toContain('| ✓ done | Old grid |');
    expect(text).toContain('Which screen first?');
  });

  it('says nothing is running when a stop or hold finds nothing', () => {
    const f = { title: 'Klik pictures', running: 0, stopped: false, did: null };
    expect(haltText('stop', f)).toBe(
      'Nothing is running in "Klik pictures", so there is nothing to stop.',
    );
    expect(haltText('hold', f)).toContain('nothing to hold');
    expect(haltText('go', f)).toContain('nothing to set going');
    expect(haltText('go', { ...f, stopped: true })).toContain('no longer stopped');
    expect(haltText('stop', { ...f, running: 1, did: 'Stopped "Klik pictures".' })).toBe(
      'Stopped "Klik pictures".',
    );
  });
});
