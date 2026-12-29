import { describe, expect, it, vi } from 'vitest';
import {
  atRest,
  carryHandover,
  CHECK_HEADING,
  type DeliveryFacts,
  deliveryLine,
  fixOrder,
  HANDOVER_CHOICES,
  type HandoverContent,
  handoverDue,
  type HandoverFacts,
  handoverSignature,
  handoverText,
  inMotion,
  isSettled,
  lookAtLines,
  NOT_DEPLOYED,
  type RestItem,
  sentBackText,
  STUCK_CHOICES,
  strayRepos,
  strayText,
  unrecordedTrees,
} from './delivery.js';
import { HELD } from '../threads/doneGate.js';

const at = (minute: number) => new Date(Date.UTC(2026, 11, 29, 10, minute));
const piece = (state: string, over: Partial<RestItem> = {}): RestItem => ({
  state,
  repos: ['core'],
  starting: false,
  finishedAt: state === 'done' || state === 'set_aside' || state === 'problem' ? at(0) : null,
  ...over,
});

const delivery = (over: Partial<DeliveryFacts> = {}): DeliveryFacts => ({
  id: 1,
  repo: 'emagineer-core',
  branch: 'mycroft/t9-docs',
  base: 'main',
  tree: '/work/t9/emagineer-core',
  stage: 'checks_running',
  prNumber: 12,
  prUrl: 'https://github.com/o/emagineer-core/pull/12',
  checks: 'pending',
  checkRuns: null,
  review: null,
  reviewNotes: null,
  reason: null,
  ...over,
});

describe('atRest', () => {
  it('is at rest when the last piece at the repo finished', () => {
    expect(atRest([piece('done')], 'core')).toBe(true);
  });

  it('is not at rest while a piece is under way, waiting, starting, held or asking', () => {
    for (const state of ['working', 'waiting', 'held', 'needs_operator'])
      expect(atRest([piece('done'), piece(state)], 'core')).toBe(false);
    expect(atRest([piece('done'), piece('done', { starting: true })], 'core')).toBe(false);
  });

  it('takes no notice of pieces that touch no repo', () => {
    expect(atRest([piece('done'), piece('working', { repos: [] })], 'core')).toBe(true);
    expect(atRest([piece('done', { repos: [] })], 'core')).toBe(false);
  });

  it('judges each repo by the pieces that touch it', () => {
    // The thread's second repo is finished while work goes on in the first:
    // the second is delivered now, and the first is not yet.
    const items = [piece('working', { repos: ['core'] }), piece('done', { repos: ['app'] })];
    expect(atRest(items, 'app')).toBe(true);
    expect(atRest(items, 'core')).toBe(false);
    // A piece that touches both holds both.
    const both = [piece('done', { repos: ['app'] }), piece('waiting', { repos: ['core', 'app'] })];
    expect(atRest(both, 'app')).toBe(false);
  });

  it('judges a repo no piece named by every piece that touches a repo', () => {
    expect(atRest([piece('done', { repos: ['core'] })], 'other')).toBe(true);
    expect(atRest([piece('working', { repos: ['core'] })], 'other')).toBe(false);
  });

  it('is not at rest when the piece last at the repo was stopped or failed', () => {
    expect(atRest([piece('done'), piece('set_aside', { finishedAt: at(5) })], 'core')).toBe(false);
    expect(atRest([piece('done'), piece('problem', { finishedAt: at(5) })], 'core')).toBe(false);
    // A piece set aside and then replaced by one that finished: the branch is finished work.
    expect(atRest([piece('set_aside'), piece('done', { finishedAt: at(5) })], 'core')).toBe(true);
  });

  it('is not at rest with no work at all', () => {
    expect(atRest([], 'core')).toBe(false);
  });
});

describe('strayRepos', () => {
  it("finds the repos whose git data is not under Mycroft's own clones", () => {
    expect(
      strayRepos(
        [
          { path: '/work/t9/core', gitDir: '/home/repos/o/core.git' },
          { path: '/work/t9/clone', gitDir: '/work/t9/clone/.git' },
          { path: '/work/t9/sub/made', gitDir: null },
          // A folder beside the root whose name only starts the same is not under it.
          { path: '/work/t9/near', gitDir: '/home/repos-old/x.git' },
        ],
        '/home/repos',
      ),
    ).toEqual(['/work/t9/clone', '/work/t9/sub/made', '/work/t9/near']);
  });

  it('says why work there cannot be delivered', () => {
    expect(strayText('/work/t9/clone')).toContain('/work/t9/clone');
    expect(strayText('/work/t9/clone')).toContain('is not delivered');
  });
});

describe('unrecordedTrees', () => {
  it('finds the second repo of a thread when only the first is on record', () => {
    // The fault this guards against: a thread changed two repos, only the
    // first was on record, and the second repo's work was never delivered.
    expect(
      unrecordedTrees(
        ['/work/t9/emagineer-core', '/work/t9/emagineerRN'],
        [{ tree: '/work/t9/emagineer-core' }],
      ),
    ).toEqual(['/work/t9/emagineerRN']);
  });

  it('finds nothing when every repo in the folder is on record', () => {
    expect(unrecordedTrees(['/a', '/b'], [{ tree: '/b' }, { tree: '/a' }])).toEqual([]);
  });
});

describe('deliveryLine', () => {
  it('names the repo, the pull request and where it stands', () => {
    expect(deliveryLine(delivery())).toBe('emagineer-core: pull request #12, checks running');
    expect(deliveryLine(delivery({ stage: 'reviewing', checks: 'passed' }))).toBe(
      'emagineer-core: pull request #12, checks passed, being reviewed',
    );
    expect(
      deliveryLine(
        delivery({
          stage: 'review_failed',
          reviewNotes: {
            summary: 'Two things.',
            findings: [
              { severity: 'blocker', issue: 'a' },
              { severity: 'concern', issue: 'b' },
              { severity: 'nit', issue: 'c' },
            ],
          },
        }),
      ),
    ).toBe('emagineer-core: pull request #12, review found 2 things, fixing');
    expect(
      deliveryLine(
        delivery({
          stage: 'checks_failed',
          checkRuns: [
            { name: 'checks', state: 'failed' },
            { name: 'lint', state: 'passed' },
          ],
        }),
      ),
    ).toBe('emagineer-core: pull request #12, checks failed (checks), fixing');
  });

  it('says when it waits on the operator, and when they left it', () => {
    expect(
      deliveryLine(delivery({ stage: 'stuck', reason: 'CI still fails after 3 rounds' })),
    ).toBe(
      'emagineer-core: pull request #12, not delivered: CI still fails after 3 rounds. Waiting on you',
    );
    expect(deliveryLine(delivery({ stage: 'stuck', reason: HELD }))).toContain('left as it is');
  });

  it('says a delivery is moving until it is delivered or waits on the operator', () => {
    for (const stage of ['built', 'pushed', 'checks_running', 'checks_failed', 'reviewing'])
      expect(inMotion({ stage })).toBe(true);
    expect(inMotion({ stage: 'delivered' })).toBe(false);
    expect(inMotion({ stage: 'stuck' })).toBe(false);
    expect(isSettled({ stage: 'stuck', reason: 'CI fails' })).toBe(false);
    expect(isSettled({ stage: 'stuck', reason: HELD })).toBe(true);
  });
});

describe('fixOrder', () => {
  it('carries the failed checks and the end of their log', () => {
    const order = fixOrder(delivery(), {
      why: 'checks',
      failed: [{ name: 'checks', state: 'failed', url: 'https://github.com/o/r/actions/runs/7' }],
      log: 'error TS2322: Type string is not assignable to type number',
    });
    expect(order.title).toBe('Fix: checks failing on emagineer-core');
    expect(order.ask).toContain('- checks: https://github.com/o/r/actions/runs/7');
    expect(order.ask).toContain('error TS2322');
    expect(order.ask).toContain('/work/t9/emagineer-core');
    expect(order.ask).toContain('Do not push');
  });

  it("carries the reviewer's notes", () => {
    const notes = {
      summary: 'The file lacks the list that was asked for.',
      findings: [
        { severity: 'blocker' as const, where: 'docs/a.md', issue: 'No list of colours.' },
      ],
    };
    const order = fixOrder(delivery(), { why: 'review', notes });
    expect(order.title).toBe('Fix: review found 1 thing in emagineer-core');
    expect(order.ask).toContain('The file lacks the list that was asked for.');
    expect(order.ask).toContain('1. blocker (docs/a.md): No list of colours.');
    expect(sentBackText(delivery(), { why: 'review', notes }, order.title)).toContain(
      'found 1 thing to fix',
    );
  });

  it("carries the operator's notes with the review as it stood", () => {
    const order = fixOrder(delivery(), {
      why: 'operator',
      note: 'Use British spelling.',
      notes: null,
    });
    expect(order.title).toBe('Fix: your notes on emagineer-core');
    expect(order.ask).toContain('Use British spelling.');
  });
});

describe('the question on a delivery that is stuck', () => {
  it('has exactly three choices: deliver as it is, keep trying with notes, leave it', () => {
    expect(STUCK_CHOICES.map((c) => c.how)).toEqual(['deliver', 'send_back', 'look']);
  });
});

const facts = (over: Partial<HandoverFacts> = {}): HandoverFacts => ({
  closed: false,
  items: [{ id: 1, state: 'done' }],
  deliveries: [{ id: 1, stage: 'delivered', reason: null, headSha: 'aaa', reviewSha: 'aaa' }],
  undelivered: 0,
  questions: 0,
  last: null,
  ...over,
});

describe('handoverDue', () => {
  it('is due when every piece is done and every delivery is settled', () => {
    expect(handoverDue(facts())).toBe(true);
  });

  it('waits for every repo the thread changed, each with a delivery of its own', () => {
    // Two repos changed: one delivered, the other still being checked.
    const two = [
      { id: 1, stage: 'delivered', reason: null, headSha: 'aaa', reviewSha: 'aaa' },
      { id: 2, stage: 'checks_running', reason: null, headSha: 'bbb', reviewSha: null },
    ];
    expect(handoverDue(facts({ deliveries: two }))).toBe(false);
    // Two repos changed and only one has a delivery at all: the other's work is undelivered.
    expect(handoverDue(facts({ undelivered: 1 }))).toBe(false);
    expect(
      handoverDue(
        facts({
          deliveries: [
            two[0] as (typeof two)[number],
            { ...(two[1] as (typeof two)[number]), stage: 'delivered', reviewSha: 'bbb' },
          ],
        }),
      ),
    ).toBe(true);
  });

  it('is not due while work is under way, a question is open, or nothing was delivered', () => {
    expect(
      handoverDue(
        facts({
          items: [
            { id: 1, state: 'done' },
            { id: 2, state: 'working' },
          ],
        }),
      ),
    ).toBe(false);
    expect(handoverDue(facts({ questions: 1 }))).toBe(false);
    expect(handoverDue(facts({ deliveries: [] }))).toBe(false);
    expect(handoverDue(facts({ closed: true }))).toBe(false);
  });

  it('counts a delivery the operator left as it is as settled', () => {
    const deliveries = [
      { id: 1, stage: 'delivered', reason: null, headSha: 'aaa', reviewSha: 'aaa' },
      { id: 2, stage: 'stuck', reason: HELD, headSha: 'bbb', reviewSha: 'bbb' },
    ];
    expect(handoverDue(facts({ deliveries }))).toBe(true);
    expect(
      handoverDue(facts({ deliveries: [{ ...deliveries[1], reason: 'CI fails' } as never] })),
    ).toBe(false);
  });

  it('is made once for what it stands on, and again when new work is delivered', () => {
    const first = facts();
    const told = handoverSignature(first);
    expect(handoverDue({ ...first, last: told })).toBe(false);
    // A change was asked for: a new piece, not yet done.
    const changing = facts({
      last: told,
      items: [
        { id: 1, state: 'done' },
        { id: 2, state: 'working' },
      ],
    });
    expect(handoverDue(changing)).toBe(false);
    // It finished and its commit was delivered: handed over again.
    const again = facts({
      last: told,
      items: [
        { id: 1, state: 'done' },
        { id: 2, state: 'done' },
      ],
      deliveries: [{ id: 1, stage: 'delivered', reason: null, headSha: 'ccc', reviewSha: 'ccc' }],
    });
    expect(handoverDue(again)).toBe(true);
  });
});

const content = (over: Partial<HandoverContent> = {}): HandoverContent => ({
  title: 'Docs for the release pipeline',
  pieces: [{ title: 'Write the page', result: 'Added docs/release.md.' }],
  adjustments: [],
  deliveries: [
    delivery({
      stage: 'delivered',
      checks: 'passed',
      checkRuns: [{ name: 'checks', state: 'passed' }],
      review: 'passed',
    }),
  ],
  pages: [],
  pictures: [],
  files: ['/work/t9/emagineer-core/docs/release.md'],
  more: 0,
  ...over,
});

describe('handoverText', () => {
  it('puts the links between the summary and the steps to check it', () => {
    const text = handoverText(
      content(),
      `The release page is written and delivered.\n\n${CHECK_HEADING}\n1. Open the pull request.\n2. Read docs/release.md.`,
    );
    const lines = text.split('\n');
    expect(lines[0]).toBe('**Ready for you: Docs for the release pipeline**');
    expect(text).toContain(
      '- [emagineer-core: pull request #12](https://github.com/o/emagineer-core/pull/12): checks passed (1), review passed',
    );
    expect(text).toContain('- File: /work/t9/emagineer-core/docs/release.md');
    expect(text.indexOf('The release page is written')).toBeLessThan(text.indexOf('**Look at**'));
    expect(text.indexOf('**Look at**')).toBeLessThan(text.indexOf(CHECK_HEADING));
    expect(text.trim().endsWith('2. Read docs/release.md.')).toBe(true);
    // The heading is there once.
    expect(text.split(CHECK_HEADING)).toHaveLength(2);
  });

  it('says where the work was adjusted from what was asked, and why', () => {
    const text = handoverText(
      content({
        adjustments: [
          { what: 'The page is in docs/, not the README.', why: 'The README is generated.' },
        ],
      }),
      'Done.',
    );
    expect(text).toContain(
      'Adjusted from your request: The page is in docs/, not the README. Why: The README is generated.',
    );
  });

  it('is still whole when the model wrote nothing', () => {
    const text = handoverText(content(), null);
    expect(text).toContain('- Write the page: Added docs/release.md.');
    expect(text).toContain('**Look at**');
    expect(text).toContain(CHECK_HEADING);
  });

  it('lists a delivery the operator took as it is for what it is', () => {
    const [line] = lookAtLines(
      content({
        deliveries: [delivery({ stage: 'delivered', review: 'failed', checks: 'passed' })],
      }),
    );
    expect(line).toContain('delivered as it is by you (review failed)');
  });
});

describe('the handover question', () => {
  it('has exactly three choices, in order: merge it, change something, not now', () => {
    expect(HANDOVER_CHOICES.map((c) => c.label)).toEqual([
      'Good: merge it',
      'Change something',
      'Not now',
    ]);
    // Only the first merges, and none deploys.
    expect(HANDOVER_CHOICES.map((c) => c.how)).toEqual(['merge', 'look', 'look']);
  });

  const deps = () => ({
    merge: vi.fn(async () => 'Done: merged emagineer-core pull request #12 into main.'),
    startWork: vi.fn(async (_id: number, ask: string) => ask.slice(0, 20)),
  });

  it('merges through the release path, once, and says plainly that nothing was deployed', async () => {
    const d = deps();
    const said = await carryHandover('merge', 9, undefined, d);
    expect(d.merge).toHaveBeenCalledTimes(1);
    expect(d.merge).toHaveBeenCalledWith(9);
    expect(d.startWork).not.toHaveBeenCalled();
    expect(said).toContain('merged emagineer-core pull request #12');
    expect(said).toContain(NOT_DEPLOYED);
  });

  it('merges nothing for "change something", and makes typed words into work', async () => {
    const d = deps();
    expect(await carryHandover('change', 9, undefined, d)).toContain(
      'your next line here becomes work',
    );
    expect(d.startWork).not.toHaveBeenCalled();
    const said = await carryHandover('change', 9, 'Add a section on rollbacks', d);
    expect(d.startWork).toHaveBeenCalledWith(9, 'Add a section on rollbacks');
    expect(d.merge).not.toHaveBeenCalled();
    expect(said).toContain('Nothing was merged');
  });

  it('does nothing at all for "not now"', async () => {
    const d = deps();
    const said = await carryHandover('not_now', 9, undefined, d);
    expect(d.merge).not.toHaveBeenCalled();
    expect(d.startWork).not.toHaveBeenCalled();
    expect(said).toContain('Nothing was merged');
  });
});
