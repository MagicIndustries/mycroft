import { describe, expect, it } from 'vitest';
import type { ThreadCard } from '@app/shared/thread/threadConsole.js';
import {
  conditionOf,
  arrangePins,
  latestPictures,
  pictureKey,
  caretAtEdge,
  completeName,
  inList,
  listThreads,
  needsYou,
  orderThreads,
  step,
  targetOf,
  worthChecking,
  drawn,
  linesShown,
  foldFinished,
  stepRail,
  mailInLine,
  waitingBelow,
  statusOf,
} from './consoleModel.js';

const card = (id: number, title: string, state: ThreadCard['state'], activeAt: string) =>
  ({ id, title, state, activeAt: new Date(activeAt) }) as ThreadCard;

const threads = [
  card(1, 'Catalogue upkeep', 'idle', '2026-12-10'),
  card(2, 'News in the app', 'running', '2026-12-14'),
  card(3, 'Deploy the hub', 'needs_you', '2026-12-12'),
  card(4, 'News widgets', 'idle', '2026-12-13'),
];

describe('the console', () => {
  it('lists what needs the operator first, then by latest activity', () => {
    expect(orderThreads(threads).map((t) => t.id)).toEqual([3, 2, 4, 1]);
  });
  it('lists a split thread under its parent, and places the tree by its most pressing state', () => {
    const tree = [
      ...threads,
      { ...card(5, 'Match speed test', 'needs_you', '2026-12-11'), parent_id: 1 },
      { ...card(6, 'Orphan', 'idle', '2026-12-09'), parent_id: 99 },
    ] as ThreadCard[];
    expect(listThreads(tree).map((r) => [r.thread.id, r.depth, r.group])).toEqual([
      [3, 0, 'needs_you'],
      [1, 0, 'needs_you'],
      [5, 1, 'needs_you'],
      [2, 0, 'running'],
      [4, 0, 'idle'],
      [6, 0, 'idle'],
    ]);
  });
  it("lists pinned threads first, in the operator's order, with what split out of them", () => {
    const tree = [
      { ...card(1, 'Catalogue upkeep', 'idle', '2026-12-10'), pinOrder: 1 },
      card(2, 'News in the app', 'running', '2026-12-14'),
      card(3, 'Deploy the hub', 'needs_you', '2026-12-12'),
      { ...card(4, 'News widgets', 'done', '2026-12-13'), parent_id: 2, pinOrder: 0 },
      { ...card(5, 'Match speed test', 'idle', '2026-12-11'), parent_id: 1 },
    ] as ThreadCard[];
    expect(listThreads(tree).map((r) => [r.thread.id, r.depth, r.group])).toEqual([
      [4, 0, 'pinned'],
      [1, 0, 'pinned'],
      [5, 1, 'pinned'],
      [3, 0, 'needs_you'],
      [2, 0, 'running'],
    ]);
  });
  it('lists what waits on the operator, longest wait first, one line per thread', () => {
    const need = (reason: string, since: string) => ({
      reason,
      detail: null,
      since: new Date(since),
    });
    const waiting = [
      {
        ...card(1, 'Catalogue upkeep', 'needs_you', '2026-12-10'),
        needs: [need('Asked you a question', '2026-12-14')],
      },
      { ...card(2, 'News in the app', 'running', '2026-12-14'), needs: [] },
      {
        ...card(3, 'Deploy the hub', 'needs_you', '2026-12-12'),
        needs: [
          need('Its last turn failed', '2026-12-13'),
          need('Blocked until you allow something', '2026-12-11'),
        ],
      },
    ] as unknown as ThreadCard[];
    expect(needsYou(waiting).map((w) => [w.thread.id, w.reason])).toEqual([
      [3, 'Blocked until you allow something'],
      [1, 'Asked you a question'],
    ]);
  });
  it('moves a dragged thread among the pinned ones, or lets it go', () => {
    expect(arrangePins([1, 2, 3], 3, { pin: true, before: 1 })).toEqual([3, 1, 2]);
    expect(arrangePins([1, 2], 7, { pin: true, before: null })).toEqual([1, 2, 7]);
    expect(arrangePins([1, 2, 3], 2, { pin: false })).toEqual([1, 3]);
  });
  it('looks at a draft again only when it has changed enough', () => {
    expect(worthChecking('/note something to file away', undefined)).toBe(false);
    expect(worthChecking('test how fast matching is', undefined)).toBe(true);
    expect(worthChecking('test how fast matching is', 'test how fast matching')).toBe(false);
    expect(
      worthChecking('test how fast matching is on the new model', 'test how fast matching'),
    ).toBe(true);
    expect(worthChecking('something else', 'test how fast matching')).toBe(true);
  });
  it('steps through the list and stops at its ends', () => {
    expect(step([3, 2, 4, 1], null, 1)).toBe(3);
    expect(step([3, 2, 4, 1], null, -1)).toBe(1);
    expect(step([3, 2, 4, 1], 2, 1)).toBe(4);
    expect(step([3, 2, 4, 1], 1, 1)).toBe(1);
  });
  it('completes a name being typed after @', () => {
    expect(completeName('@cat', threads)).toBe('@catalogue-upkeep ');
    expect(completeName('@zzz', threads)).toBeNull();
    expect(completeName('@cat fix it', threads)).toBeNull();
  });
  it('aims the prompt at a thread only when exactly one is selected', () => {
    expect(targetOf([4])).toBe(4);
    expect(targetOf([])).toBeNull();
    expect(targetOf([4, 2])).toBeNull();
  });
  it('knows when the caret is on the first or last line', () => {
    expect(caretAtEdge('one\ntwo', 2, 'first')).toBe(true);
    expect(caretAtEdge('one\ntwo', 5, 'first')).toBe(false);
    expect(caretAtEdge('one\ntwo', 5, 'last')).toBe(true);
  });
});

describe("a thread's history as it is drawn", () => {
  const at = (minute: number) => new Date(2026, 11, 19, 10, minute);
  const line = (key: string, voice: string, minute: number) => ({ key, voice, at: at(minute) });
  it('folds a run of background lines and leaves a short one alone', () => {
    const shape = drawn(
      [
        line('a', 'you', 0),
        line('b', 'background', 1),
        line('c', 'background', 2),
        line('d', 'background', 3),
        line('e', 'speaks', 4),
        line('f', 'background', 5),
        line('g', 'record', 6),
      ],
      null,
    ).map((d) =>
      d.kind === 'fold' ? `fold:${d.items.length}` : d.kind === 'line' ? d.item.key : 'new',
    );
    expect(shape).toEqual(['a', 'fold:3', 'e', 'f', 'g']);
  });
  it('marks where the lines the operator has not seen begin', () => {
    const shape = drawn(
      [line('a', 'you', 0), line('b', 'speaks', 1), line('c', 'speaks', 5)],
      at(2),
    ).map((d) => (d.kind === 'line' ? d.item.key : d.kind));
    expect(shape).toEqual(['a', 'b', 'new', 'c']);
  });
  it('puts no marker when everything is new or nothing is', () => {
    const items = [line('a', 'you', 3), line('b', 'speaks', 4)];
    expect(drawn(items, at(0)).some((d) => d.kind === 'new')).toBe(false);
    expect(drawn(items, at(9)).some((d) => d.kind === 'new')).toBe(false);
    expect(drawn(items, null).some((d) => d.kind === 'new')).toBe(false);
  });
  it('does not fold a run across the marker', () => {
    const shape = drawn(
      [
        line('a', 'background', 0),
        line('b', 'background', 1),
        line('c', 'background', 5),
        line('d', 'background', 6),
      ],
      at(2),
    ).map((d) => d.kind);
    expect(shape).toEqual(['line', 'line', 'new', 'line', 'line']);
  });
});

describe("which of a thread's lines are drawn", () => {
  const items = [
    { key: 'a', voice: 'you' },
    { key: 'b', voice: 'background' },
    { key: 'c', voice: 'background' },
    { key: 'd', voice: 'background' },
    { key: 'e', voice: 'speaks' },
  ];
  const keys = (shown: { key: string }[]) => shown.map((i) => i.key).join('');
  it('leaves background lines to the setting on an ordinary thread', () => {
    expect(keys(linesShown(items, 'folded', false))).toBe('abcde');
    expect(keys(linesShown(items, 'shown', false))).toBe('abcde');
    expect(keys(linesShown(items, 'hidden', false))).toBe('ae');
  });
  it('never draws background lines on a core thread, whatever the setting', () => {
    for (const setting of ['folded', 'shown', 'hidden'] as const)
      expect(keys(linesShown(items, setting, true))).toBe('ae');
  });
  it('so a core thread has no folded row', () => {
    const at = new Date(2026, 11, 29, 10, 0);
    const shape = drawn(
      linesShown(
        items.map((i) => ({ ...i, at })),
        'folded',
        true,
      ),
      null,
    ).map((d) => d.kind);
    expect(shape).toEqual(['line', 'line']);
  });
});

describe('the list of threads, grouped another way than by state', () => {
  const filed = (
    id: number,
    state: ThreadCard['state'],
    headline: string | null,
    project: string | null,
    node: string | null,
  ) =>
    ({
      ...card(id, `thread ${id}`, state, '2026-12-10'),
      headline,
      project,
      workers: node ? [{ node, state: 'idle' }] : [],
    }) as unknown as ThreadCard;
  const list = [
    filed(1, 'idle', 'Brickieverse', 'core', 'Ursa'),
    filed(2, 'needs_you', null, 'mailhat', 'Styx'),
    filed(3, 'running', 'Brickieverse', 'the app', 'Ursa'),
    filed(4, 'idle', null, null, null),
  ];
  const shape = (by: 'project' | 'node') =>
    listThreads(list, by).map((row) => `${row.label}:${row.thread.id}`);

  it('files each thread under its initiative or area, failing that its repo project', () => {
    expect(shape('project')).toEqual([
      'Brickieverse:3',
      'Brickieverse:1',
      'mailhat:2',
      'No project yet:4',
    ]);
  });
  it('holds still when threads get busy or go quiet: headings by name, threads newest first', () => {
    // The operator, 2026-12-28: he places them himself; nothing else moves them.
    const busy = list.map(
      (t) => ({ ...t, state: t.id === 1 ? 'needs_you' : 'idle' }) as ThreadCard,
    );
    expect(listThreads(busy, 'project').map((r) => `${r.label}:${r.thread.id}`)).toEqual(
      shape('project'),
    );
  });
  it('groups by the machine each runs on', () => {
    expect(shape('node')).toEqual(['Styx:2', 'Ursa:3', 'Ursa:1', 'Not started:4']);
  });
  it('keeps pinned threads first, under their own heading, by state or by node', () => {
    const pinned = [...list, { ...filed(5, 'idle', 'Vulcan', 'core', 'Ursa'), pinOrder: 1 }];
    for (const by of ['state', 'node'] as const)
      expect(listThreads(pinned as ThreadCard[], by)[0]).toMatchObject({
        group: 'pinned',
        label: 'Pinned',
      });
  });
  it('by project, keeps a pinned thread in its project and puts that project first', () => {
    const pinned = [
      ...list,
      { ...filed(5, 'idle', 'Vulcan', 'core', 'Ursa'), pinOrder: 2 },
      { ...filed(6, 'idle', 'Brickieverse', 'the app', 'Ursa'), pinOrder: 1 },
    ];
    expect(
      listThreads(pinned as ThreadCard[], 'project').map((row) => `${row.label}:${row.thread.id}`),
    ).toEqual([
      'Brickieverse:6',
      'Brickieverse:3',
      'Brickieverse:1',
      'Vulcan:5',
      'mailhat:2',
      'No project yet:4',
    ]);
  });
  it('by project, says what a heading sits under and keeps headings under the same thing together', () => {
    const under = (
      id: number,
      state: ThreadCard['state'],
      headline: string,
      within: string | null,
    ) => ({ ...filed(id, state, headline, null, null), headlineWithin: within }) as ThreadCard;
    const rows = listThreads(
      [
        under(1, 'needs_you', 'Web Clipper', 'mycroft'),
        under(2, 'running', 'Lemoji pipeline', 'Emagineer platform'),
        under(3, 'idle', 'Knowledgebase', 'mycroft'),
      ],
      'project',
    );
    expect(rows.map((row) => `${row.within} › ${row.label}:${row.thread.id}`)).toEqual([
      'Emagineer platform › Lemoji pipeline:2',
      'mycroft › Knowledgebase:3',
      'mycroft › Web Clipper:1',
    ]);
  });
  it('still groups by state unless told otherwise', () => {
    expect(listThreads(list).map((row) => row.label)).toEqual([
      'Needs you',
      'Running',
      'Idle',
      'Idle',
    ]);
  });
});

describe('finished helpers', () => {
  const helper = (id: number, state: ThreadCard['state'], parent: number) =>
    ({
      ...card(id, `helper ${id}`, state, '2026-12-14'),
      kind: 'helper',
      parent_id: parent,
    }) as ThreadCard;
  const list = [
    card(1, 'News in the app', 'running', '2026-12-14'),
    helper(2, 'running', 1),
    helper(3, 'done', 1),
    helper(4, 'done', 1),
    helper(5, 'done', 3),
  ];
  const shape = (items: ReturnType<typeof foldFinished>) =>
    items.map((item) =>
      item.kind === 'row' ? item.row.thread.id : `${item.count} of ${item.parent}`,
    );

  it('folds them into one row under their thread, and leaves one still at work', () => {
    expect(shape(foldFinished(listThreads(list), new Set()))).toEqual([1, 2, '2 of 1']);
  });
  it('lists them again when the fold is opened, each with what it set off', () => {
    const items = shape(foldFinished(listThreads(list), new Set([1])));
    expect(items.slice(0, 3)).toEqual([1, 2, '2 of 1']);
    expect(items.slice(3).sort()).toEqual([3, 4, 5]);
    // The helper of a helper comes straight after the helper that set it off.
    expect(items.indexOf(5)).toBe(items.indexOf(3) + 1);
  });
  it('keeps the selected one listed while the rest stay folded', () => {
    expect(shape(foldFinished(listThreads(list), new Set(), [4]))).toEqual([1, 2, '2 of 1', 4]);
  });
  it('does not let finished helpers take the places kept for closed threads', () => {
    const closed = [1, 2, 3, 4, 5].map((n) => card(10 + n, `closed ${n}`, 'done', `2026-12-0${n}`));
    const many = [...list, ...closed, helper(30, 'done', 99)];
    const ids = orderThreads(many).map((t) => t.id);
    for (const n of [11, 12, 13, 14, 15, 3, 4, 5]) expect(ids).toContain(n);
    // Its thread is not listed, so nor is it.
    expect(ids).not.toContain(30);
  });
});

describe('the list as steps', () => {
  const child = (id: number, state: ThreadCard['state'], parent: number, activeAt: string) =>
    ({ ...card(id, `thread ${id}`, state, activeAt), parent_id: parent }) as ThreadCard;
  const list = [
    card(1, 'Brick room', 'idle', '2026-12-14'),
    child(2, 'done', 1, '2026-12-10'),
    child(3, 'idle', 1, '2026-12-13'),
    child(4, 'done', 1, '2026-12-11'),
    child(5, 'done', 3, '2026-12-12'),
    card(6, 'On its own', 'idle', '2026-12-09'),
  ];
  const shape = (items: ReturnType<typeof stepRail>) =>
    items.map((item) =>
      item.kind === 'row'
        ? item.row.thread.id
        : `${item.open ? 'less' : `${item.count} more`} of ${item.parent}`,
    );
  const rows = listThreads(list);

  it('shows a primary thread, the thread under it last active, and folds the rest', () => {
    expect(shape(stepRail(rows, new Set()))).toEqual([1, 3, '3 more of 1', 6]);
  });
  it('always shows a thread under it that needs the operator, and one that is selected', () => {
    const needing = list.map((t) =>
      t.id === 4 ? ({ ...t, state: 'needs_you' } as ThreadCard) : t,
    );
    const shown = shape(stepRail(listThreads(needing), new Set()));
    expect(shown).toContain(4);
    expect(shape(stepRail(rows, new Set(), [5]))).toContain(5);
  });
  it('shows everything under a primary thread that is opened, or whose heading is', () => {
    const opened = shape(stepRail(rows, new Set([1])));
    expect(opened.filter((x) => typeof x === 'number').sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(opened).toContain('less of 1');
    const group = rows[0]?.group ?? '';
    expect(
      shape(stepRail(rows, new Set(), [], new Set([group]))).filter((x) => typeof x === 'number'),
    ).toHaveLength(6);
  });
  it('says how many of the folded threads are at work', () => {
    const working = list.map((t) => (t.id === 2 ? ({ ...t, state: 'running' } as ThreadCard) : t));
    // Thread 3 was active last and is shown; 2 (at work), 4 and 5 are folded.
    const fold = stepRail(listThreads(working), new Set()).find((item) => item.kind === 'fold');
    expect(fold && fold.kind === 'fold' ? [fold.count, fold.running] : null).toEqual([3, 1]);
  });
});

describe('latestPictures', () => {
  const pics = (text: string) => text.split(' ').filter((w) => w.endsWith('.svg'));
  it('keeps each picture at its last mention, whatever folder it was named from', () => {
    const items = [
      { key: 'a', voice: 'speaks', text: 'design/icon/final/icon.svg' },
      { key: 'b', voice: 'background', text: 'x/final/icon.svg' },
      {
        key: 'c',
        voice: 'speaks',
        text: '/Users/t/w/t185/design/icon/final/icon.svg other/one.svg',
      },
    ];
    const latest = latestPictures(items, pics);
    expect(latest.get(pictureKey('final/icon.svg'))).toBe('c');
    expect(latest.get('other/one.svg')).toBe('c');
    expect([...latest.values()]).not.toContain('b');
  });
});

describe('conditionOf', () => {
  const base = {
    kind: 'work',
    parentTitle: null,
    stoppedAt: null,
    mail: null,
    workers: [],
    blocked: null,
    needs: [],
  } as unknown as Parameters<typeof conditionOf>[0];
  it('says a closed child sends what is typed to the thread it came from', () => {
    const c = conditionOf({ ...base, state: 'done', parentTitle: 'rn notes test' });
    expect(c.now).toBe('Closed. Its last report went back to "rn notes test".');
    expect(c.typing).toContain('goes to "rn notes test"');
    expect(conditionOf({ ...base, state: 'done' }).typing).toContain('/reopen');
  });
  it('says when nothing is running and that typing starts it again', () => {
    expect(conditionOf({ ...base, state: 'idle' }).typing).toBe(
      'Nothing is running: typing here carries it on.',
    );
  });
  it('says what it is running, and mail that has not reached it', () => {
    const c = conditionOf({
      ...base,
      state: 'running',
      workers: [{ state: 'working', command: 'Bash git status' }],
      mail: { count: 2, since: new Date('2026-12-27T01:25:00') },
    } as unknown as Parameters<typeof conditionOf>[0]);
    expect(c.now).toMatch(
      /^Working: Bash git status\. 2 messages from .* reach its session at its next step\.$/,
    );
  });
  it('warns of mail only when it is not just in line behind a turn', () => {
    const mail = { count: 1, since: new Date('2026-12-27T01:25:00') };
    expect(mailInLine({ state: 'running', mail })).toBe(true);
    expect(mailInLine({ state: 'idle', mail })).toBe(false);
    expect(mailInLine({ state: 'running', mail: null })).toBe(false);
    expect(conditionOf({ ...base, state: 'idle', mail }).now).toContain(
      '1 message waiting to reach its session',
    );
  });
});

describe('waitingBelow', () => {
  const t = (id: number, parent_id: number | null, state: ThreadCard['state']) => ({
    id,
    parent_id,
    state,
  });
  it('finds what waits on the operator under a thread, at any depth', () => {
    // As seen 2026-12-27: 194 asked under "rn notes test" (191), and was missed.
    const list = [
      t(191, null, 'running'),
      t(194, 191, 'needs_you'),
      t(195, 191, 'done'),
      t(199, 195, 'needs_you'),
      t(200, null, 'needs_you'),
    ];
    expect(waitingBelow(list, 191)).toEqual([194, 199]);
    expect(waitingBelow(list, 195)).toEqual([199]);
    expect(waitingBelow(list, 200)).toEqual([]);
  });
  it('does not loop on a thread listed under itself', () => {
    expect(waitingBelow([t(1, 2, 'needs_you'), t(2, 1, 'needs_you')], 1)).toEqual([2]);
  });
});

describe('statusOf', () => {
  const t = (id: number, parent_id: number | null, state: ThreadCard['state'], more = {}) =>
    ({
      id,
      parent_id,
      title: `t${id}`,
      state,
      kind: 'work',
      parentTitle: parent_id ? `t${parent_id}` : null,
      stoppedAt: null,
      mail: null,
      workers: [],
      blocked: null,
      needs: [],
      ...more,
    }) as unknown as Parameters<typeof statusOf>[0];
  it('says a question under the thread is waiting on the operator, as seen on "rn notes test"', () => {
    const parent = t(191, null, 'running');
    const all = [parent, t(194, 191, 'needs_you'), t(192, 191, 'done'), t(193, 191, 'done')];
    const s = statusOf(parent, all);
    expect(s.tone).toBe('you');
    expect(s.headline).toBe('Waiting on you in "t194"');
    expect(s.below.map((b) => b.label)).toEqual(['1 waiting on you', '2 done']);
  });
  it('says a message queued behind a turn on a line of its own', () => {
    const s = statusOf(
      t(191, null, 'running', { mail: { count: 1, since: new Date('2026-12-27T03:59:00') } }),
      [],
    );
    expect(s.tone).toBe('working');
    expect(s.queued).toMatch(/^Your message from .* reaches its session at its next step\.$/);
  });
  it('calls mail stuck only once the server says it has waited too long', () => {
    const since = new Date('2026-12-27T01:25:00');
    const s = statusOf(t(194, null, 'idle', { mail: { count: 1, since, lost: true } }), []);
    expect(s.tone).toBe('stuck');
  });
  it('says where a message just sent is waiting, not that it is stuck', () => {
    const why = 'Got it, but its session is waiting on a job it started in the background.';
    const s = statusOf(
      t(191, null, 'idle', { mail: { count: 1, since: new Date(), why, lost: false } }),
      [],
    );
    expect(s.tone).toBe('queued');
    expect(s.headline).toBe('Your message is waiting');
    expect(s.detail).toBe(why);
  });
  it('says what a stopped turn is waiting on, not that it stopped', () => {
    const waitingOn = {
      job: 'gh run watch 52 --exit-status',
      said: 'The deploy to test is still going.',
    };
    const s = statusOf(t(191, null, 'idle', { waitingOn }), []);
    expect(s.headline).toBe('Waiting on a job it started');
    expect(s.detail).toContain('The deploy to test is still going.');
    expect(s.tone).toBe('working');
  });
  it('says done, where its report went, and what under it is still open', () => {
    const done = t(195, 191, 'done');
    const s = statusOf(done, [done, t(199, 195, 'running')]);
    expect(s.headline).toBe('Done and closed');
    expect(s.detail).toContain('report went back to "t191"');
    expect(s.detail).toContain('1 thread under it is still open');
  });
});

describe('inList', () => {
  it('leaves out the threads pieces of the core’s work are done in', () => {
    const all = [
      { ...card(1, 'Rename the tables', 'running', '2026-12-29'), kind: 'work' },
      { ...card(2, 'Find every use', 'running', '2026-12-29'), kind: 'item', parent_id: 1 },
      { ...card(3, 'A helper', 'running', '2026-12-29'), kind: 'helper', parent_id: 1 },
    ] as ThreadCard[];
    expect(inList(all).map((t) => t.id)).toEqual([1, 3]);
  });
});
