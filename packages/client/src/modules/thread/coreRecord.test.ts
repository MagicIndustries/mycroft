import { PLAN_STEP_STATE } from '@app/shared/planStep/planStep.constants.js';
import { WORK_ITEM_STATE } from '@app/shared/workItem/workItem.constants.js';
import { describe, expect, it } from 'vitest';
import {
  CORE_TABS,
  CORE_TABS_KEPT,
  coreCardWord,
  coreStatus,
  coreTabsByThread,
  coreTabsFrom,
  PLAIN_TABS,
  piecesUnderWay,
  STEP_MARK,
  stepDetail,
  tabFor,
  tabLabel,
  coreAsksFor,
  underWayWords,
  WORK_MARK,
  withCoreTab,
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

describe("a core thread's tab, remembered by the browser", () => {
  it('reads what was kept, the latest choice first', () => {
    const kept = JSON.stringify([
      [12, 'brief'],
      [7, 'output'],
    ]);
    expect(coreTabsFrom(kept)).toEqual([
      [12, 'brief'],
      [7, 'output'],
    ]);
    expect(tabFor({ id: 7, core: true }, coreTabsByThread(coreTabsFrom(kept)), 'thread')).toBe(
      'output',
    );
  });

  it('reads nothing from what is missing or is not a list', () => {
    expect(coreTabsFrom(null)).toEqual([]);
    expect(coreTabsFrom('')).toEqual([]);
    expect(coreTabsFrom('not json')).toEqual([]);
    expect(coreTabsFrom('{"12":"brief"}')).toEqual([]);
  });

  it('leaves out an unknown tab, a bad thread number and a thread named twice', () => {
    const kept = JSON.stringify([
      [12, 'brief'],
      [3, 'settings'],
      ['4', 'work'],
      [0, 'work'],
      [1.5, 'work'],
      'brief',
      [12, 'output'],
      [9, 'thread'],
    ]);
    expect(coreTabsFrom(kept)).toEqual([
      [12, 'brief'],
      [9, 'thread'],
    ]);
  });

  it("puts a new choice first and replaces the thread's earlier one", () => {
    const was = coreTabsFrom(
      JSON.stringify([
        [12, 'brief'],
        [7, 'output'],
      ]),
    );
    expect(withCoreTab(was, 7, 'work')).toEqual([
      [7, 'work'],
      [12, 'brief'],
    ]);
    expect(withCoreTab(was, 30, 'thread')).toEqual([
      [30, 'thread'],
      [12, 'brief'],
      [7, 'output'],
    ]);
  });

  it('keeps only the latest choices', () => {
    expect(
      withCoreTab(withCoreTab(withCoreTab([], 1, 'work', 2), 2, 'brief', 2), 3, 'output', 2),
    ).toEqual([
      [3, 'output'],
      [2, 'brief'],
    ]);
    const many = JSON.stringify(
      Array.from({ length: CORE_TABS_KEPT + 5 }, (_, i) => [i + 1, 'work']),
    );
    expect(coreTabsFrom(many)).toHaveLength(CORE_TABS_KEPT);
  });
});

describe('work under way, as the top bar counts it', () => {
  const thread = (core: boolean, underWay: number | undefined, working: number) => ({
    core,
    underWay,
    workers: Array.from({ length: working }, () => ({ state: 'working' })),
  });

  it('adds the pieces at work in core threads to the sessions working elsewhere', () => {
    // Four sessions work in all: two of them for the core thread's three pieces.
    expect(piecesUnderWay([thread(true, 3, 2), thread(false, undefined, 2)], 4)).toBe(5);
  });

  it("does not count a core thread's sessions a second time", () => {
    expect(piecesUnderWay([thread(true, 1, 1)], 1)).toBe(1);
    expect(piecesUnderWay([thread(true, 0, 1)], 1)).toBe(0);
  });

  it('counts sessions working for threads that are not listed', () => {
    expect(piecesUnderWay([thread(true, 2, 0)], 3)).toBe(5);
  });

  it('is not given when there is no core thread, or the server does not say', () => {
    expect(piecesUnderWay([thread(false, undefined, 2)], 2)).toBeNull();
    expect(piecesUnderWay([], 0)).toBeNull();
    expect(piecesUnderWay([thread(true, undefined, 1)], 1)).toBeNull();
  });

  it('says one piece and many pieces', () => {
    expect(underWayWords(1)).toBe('1 piece of work under way');
    expect(underWayWords(0)).toBe('0 pieces of work under way');
    expect(underWayWords(4)).toBe('4 pieces of work under way');
  });

  it('shows the limit when the operator keeps one', () => {
    expect(underWayWords(2, 6)).toBe('2 of 6 pieces of work under way');
    expect(underWayWords(1, 6)).toBe('1 of 6 pieces of work under way');
    expect(underWayWords(2, null)).toBe('2 pieces of work under way');
  });

  it("gives a thread's open questions in full, with their choices", () => {
    const long = `${'A step of the plan failed. '.repeat(20)}What do you want done?`;
    const waiting = [
      {
        thread_id: 7,
        question: {
          question: long,
          status: 'open',
          options: [{ label: 'Try it again' }, { label: 'Stop' }],
        },
      },
      { thread_id: 7, question: { question: 'Old', status: 'answered', options: [] } },
      { thread_id: 8, question: { question: 'Other thread', status: 'open', options: [] } },
      { thread_id: 7, question: null },
    ];
    expect(coreAsksFor(waiting, 7)).toEqual([
      { question: long, choices: ['Try it again', 'Stop'] },
    ]);
    expect(coreAsksFor(waiting, 9)).toEqual([]);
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

describe('coreStatus', () => {
  const line = (...args: Parameters<typeof coreStatus>) => coreStatus(...args).line;

  it('counts the pieces under way, and those still to start', () => {
    expect(line('working', [item(1, { state: 'working' }), item(2, { state: 'working' })])).toBe(
      'Working: 2 pieces under way',
    );
    expect(
      line('working', [item(1, { state: 'working' }), item(2), item(3, { state: 'done' })]),
    ).toBe('Working: 1 piece under way, 1 waiting to start');
  });

  it('counts what waits on the operator, from the asks shown or the work items', () => {
    expect(line('needs_you', [])).toBe('Needs you: 1 question');
    expect(line('needs_you', [item(1, { state: 'needs_operator' })], { asks: 2 })).toBe(
      'Needs you: 2 questions',
    );
    expect(
      line('needs_you', [
        item(1, { state: 'needs_operator' }),
        item(2, { state: 'needs_operator' }),
      ]),
    ).toBe('Needs you: 2 questions');
  });

  it('names the piece that came to a problem, and why', () => {
    const wrong = item(4, {
      title: 'Count to 60',
      state: 'problem',
      note: 'It ended twice with nothing to show.',
    });
    expect(line('problem', [item(1, { state: 'done' }), wrong])).toBe(
      'Has a problem: "Count to 60" ended twice with nothing to show',
    );
    // When it failed is said, so an old failure is not read as a new one.
    const at = new Date(2026, 11, 29, 14, 5);
    const clock = at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const day = at.toLocaleDateString([], { day: 'numeric', month: 'short' });
    const timed = [{ ...wrong, finished_at: at.toISOString() }];
    expect(line('problem', timed, { now: new Date(2026, 11, 29, 18, 0) })).toBe(
      `Has a problem: "Count to 60" ended twice with nothing to show, at ${clock}`,
    );
    expect(line('problem', timed, { now: new Date(2026, 11, 30, 9, 0) })).toBe(
      `Has a problem: "Count to 60" ended twice with nothing to show, on ${day} at ${clock}`,
    );
    expect(line('problem', [{ ...wrong, note: null }])).toBe(
      'Has a problem: "Count to 60" came to a problem',
    );
    expect(line('problem', [{ ...wrong, note: 'No room on the disk. More follows.' }])).toBe(
      'Has a problem: "Count to 60": No room on the disk',
    );
    expect(line('problem', [wrong, item(5, { state: 'problem' })])).toBe(
      'Has a problem: 2 pieces came to a problem',
    );
  });

  it('says held, and the three ways of being quiet', () => {
    expect(line('held', [item(1, { state: 'held' })])).toBe('Held by you');
    expect(line('quiet', [])).toBe('Quiet: nothing started yet');
    expect(line('quiet', [item(1, { state: 'set_aside' })])).toBe('Quiet: nothing started yet');
    expect(line('quiet', [item(1, { state: 'done' }), item(2, { state: 'set_aside' })])).toBe(
      'Quiet: everything asked for is done',
    );
    expect(line('quiet', [item(1, { state: 'done' }), item(2)])).toBe(
      'Quiet: 1 piece waiting to start',
    );
  });

  it('says the state alone until the work list has been read, and closed when closed', () => {
    expect(line('quiet', null)).toBe('Quiet');
    expect(line('working', null)).toBe('Working');
    expect(line('problem', null)).toBe('Has a problem');
    expect(line(undefined, null)).toBe('Quiet');
    expect(line('working', [item(1, { state: 'working' })], { closed: true })).toBe('Closed');
  });

  it('never speaks of sessions, models or agents', () => {
    const all = (['working', 'needs_you', 'problem', 'held', 'quiet'] as const).map((s) =>
      line(
        s,
        WORK_ITEM_STATE.map((state, i) => item(i + 1, { state })),
      ),
    );
    expect(all.join(' ')).not.toMatch(/session|model|agent|worker/i);
  });
});
