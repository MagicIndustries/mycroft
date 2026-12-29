import { PLAN_STEP_STATE } from '@app/shared/planStep/planStep.constants.js';
import { WORK_ITEM_STATE } from '@app/shared/workItem/workItem.constants.js';
import { describe, expect, it } from 'vitest';
import {
  amendmentsOf,
  briefOf,
  CORE_TABS,
  PLAIN_TABS,
  STEP_MARK,
  stepDetail,
  tabFor,
  tabLabel,
  WORK_MARK,
  type WorkItemLike,
  workRows,
} from './coreRecord.js';

const item = (id: number, over: Partial<WorkItemLike> = {}): WorkItemLike => ({
  id,
  thread_id: 10,
  title: `item ${id}`,
  state: 'waiting',
  replaces_id: null,
  ...over,
});

describe('workRows', () => {
  it('keeps only the thread asked for, newest first', () => {
    const rows = workRows([item(1), item(2, { thread_id: 7 }), item(3)], 10);
    expect(rows.map((r) => r.id)).toEqual([3, 1]);
  });

  it('puts what was set aside at the bottom', () => {
    const rows = workRows([item(1), item(2), item(3, { state: 'set_aside' }), item(4)], 10);
    expect(rows.map((r) => r.id)).toEqual([4, 2, 1, 3]);
    expect(rows.at(-1)?.setAside).toBe(true);
  });

  it('does not move a row when only its state changes', () => {
    const before = workRows([item(1), item(2), item(3)], 10).map((r) => r.id);
    const after = workRows(
      [item(1, { state: 'done' }), item(2, { state: 'working' }), item(3, { state: 'problem' })],
      10,
    ).map((r) => r.id);
    expect(after).toEqual(before);
  });

  it('marks an item that replaces another as restarted', () => {
    const rows = workRows([item(1, { state: 'set_aside' }), item(2, { replaces_id: 1 })], 10);
    expect(rows.map((r) => r.restarted)).toEqual([true, false]);
  });

  it('is empty for a thread with nothing started', () => {
    expect(workRows([item(1)], 99)).toEqual([]);
  });
});

describe('the words on screen', () => {
  const banned = /session|agent|worker|sleep|wake/i;

  it('has plain words for every work item state', () => {
    expect(WORK_ITEM_STATE.map((state) => WORK_MARK[state].word)).toEqual([
      'waiting',
      'working',
      'done',
      'problem',
      'needs you',
      'held',
      'set aside',
    ]);
  });

  it('says done, in progress or waiting for a plan step', () => {
    expect(STEP_MARK.done.word).toBe('done');
    expect(STEP_MARK.started.word).toBe('in progress');
    expect(STEP_MARK.waiting.word).toBe('waiting');
  });

  it('never uses a word the operator should not have to read', () => {
    const words = [
      ...WORK_ITEM_STATE.map((state) => WORK_MARK[state].word),
      ...PLAN_STEP_STATE.map((state) => STEP_MARK[state].word),
      ...CORE_TABS.map((tab) => tabLabel(tab, true)),
    ];
    for (const word of words) expect(word).not.toMatch(banned);
  });
});

describe('tabs', () => {
  it('names the telemetry tab Stats on a core thread only', () => {
    expect(CORE_TABS.map((tab) => tabLabel(tab, true))).toEqual([
      'Work list',
      'Brief',
      'Output',
      'Stats',
    ]);
    expect(PLAIN_TABS.map((tab) => tabLabel(tab, false))).toEqual(['Thread', 'Output']);
  });

  it('starts a core thread on its work list', () => {
    expect(tabFor({ id: 10, core: true }, {}, 'output')).toBe('work');
  });

  it('keeps each core thread its own choice', () => {
    const chosen = { 10: 'brief' } as const;
    expect(tabFor({ id: 10, core: true }, chosen, 'thread')).toBe('brief');
    expect(tabFor({ id: 7, core: true }, chosen, 'thread')).toBe('work');
  });

  it('leaves any other thread on the one remembered choice', () => {
    expect(tabFor({ id: 3, core: false }, { 3: 'brief' }, 'output')).toBe('output');
    expect(tabFor(null, {}, 'thread')).toBe('thread');
  });
});

describe('the brief', () => {
  it('finds the thread’s brief', () => {
    const briefs = [
      { id: 1, thread_id: 7, summary: 'a', wants: 'b' },
      { id: 2, thread_id: 10, summary: 'c', wants: 'd' },
    ];
    expect(briefOf(briefs, 10)?.summary).toBe('c');
    expect(briefOf(briefs, 99)).toBeNull();
  });

  it('lists a brief’s changes newest last', () => {
    const all = [
      { id: 5, brief_id: 1, text: 'later' },
      { id: 4, brief_id: 2, text: 'other' },
      { id: 3, brief_id: 1, text: 'earlier' },
    ];
    expect(amendmentsOf(all, 1).map((a) => a.text)).toEqual(['earlier', 'later']);
  });

  it('finds a step’s detail by plan and key', () => {
    const steps = [
      { plan_id: 1, key: 'a', ask: 'other plan', result: null },
      { plan_id: 2, key: 'a', ask: 'do it', result: 'did it' },
    ];
    expect(stepDetail(steps, 2, 'a')).toEqual({ ask: 'do it', result: 'did it' });
    expect(stepDetail(steps, 2, 'b')).toBeNull();
  });
});
