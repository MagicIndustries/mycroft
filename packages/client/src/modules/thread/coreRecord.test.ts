import { PLAN_STEP_STATE } from '@app/shared/planStep/planStep.constants.js';
import { WORK_ITEM_STATE } from '@app/shared/workItem/workItem.constants.js';
import { describe, expect, it } from 'vitest';
import {
  CORE_TABS,
  coreCardWord,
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
  title: `item ${id}`,
  state: 'waiting',
  replaces_id: null,
  ...over,
});

describe('workRows', () => {
  it('lists the newest first', () => {
    const rows = workRows([item(1), item(2), item(3)]);
    expect(rows.map((r) => r.id)).toEqual([3, 2, 1]);
  });

  it('puts what was set aside at the bottom', () => {
    const rows = workRows([item(1), item(2), item(3, { state: 'set_aside' }), item(4)]);
    expect(rows.map((r) => r.id)).toEqual([4, 2, 1, 3]);
    expect(rows.at(-1)?.setAside).toBe(true);
  });

  it('does not move a row when only its state changes', () => {
    const before = workRows([item(1), item(2), item(3)]).map((r) => r.id);
    const after = workRows([
      item(1, { state: 'done' }),
      item(2, { state: 'working' }),
      item(3, { state: 'problem' }),
    ]).map((r) => r.id);
    expect(after).toEqual(before);
  });

  it('marks an item that replaces another as restarted', () => {
    const rows = workRows([item(1, { state: 'set_aside' }), item(2, { replaces_id: 1 })]);
    expect(rows.map((r) => r.restarted)).toEqual([true, false]);
  });

  it('says what a waiting piece waits for, and nothing for one under way', () => {
    const why = 'It waits for "A" to finish first.';
    const rows = workRows([item(1, { note: why }), item(2, { state: 'working', note: 'step 3' })]);
    expect(rows.map((r) => r.waitsFor)).toEqual([null, why]);
  });

  it('is empty for a thread with nothing started', () => {
    expect(workRows([])).toEqual([]);
  });
});

describe('coreCardWord', () => {
  it('says how a core thread stands in plain words', () => {
    expect(coreCardWord('working')?.word).toBe('working');
    expect(coreCardWord('needs_you')?.word).toBe('needs you');
    expect(coreCardWord('problem')?.word).toBe('has a problem');
    expect(coreCardWord('held')?.word).toBe('held');
  });

  it('says nothing for a quiet thread, or one that is not the core’s', () => {
    expect(coreCardWord('quiet')).toBeNull();
    expect(coreCardWord(undefined)).toBeNull();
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
  it('finds a step’s detail by plan and key', () => {
    const steps = [
      { plan_id: 1, key: 'a', ask: 'other plan', result: null },
      { plan_id: 2, key: 'a', ask: 'do it', result: 'did it' },
    ];
    expect(stepDetail(steps, 2, 'a')).toEqual({ ask: 'do it', result: 'did it' });
    expect(stepDetail(steps, 2, 'b')).toBeNull();
  });
});
