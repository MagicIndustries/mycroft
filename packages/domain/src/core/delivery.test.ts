import { describe, expect, it, vi } from 'vitest';
import {
  atRest,
  canMerge,
  carryHandover,
  CHECK_HEADING,
  type DeliveryFacts,
  deliveryLine,
  deliveredText,
  MERGE_GO_ALWAYS,
  MERGE_GO_ONCE,
  mergeGoOf,
  mergeWaitingText,
  onceGo,
  readyToMerge,
  spentGo,
  deliveryWords,
  fixOrder,
  HANDOVER_CHOICES,
  handoverChoices,
  handoverHappened,
  localText,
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
  stepsToCome,
  unrecordedTrees,
  type WantStep,
  wholeWant,
} from './delivery.js';
import {
  CONFLICT_FIX,
  GONE,
  HELD,
  MERGED_INTO,
  NOWHERE,
  TAKEN_AS_IS,
} from '../threads/doneGate.js';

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
  pushedAt: null,
  ...over,
});

// The fault this guards against: a repo pushed to a remote that is not GitHub
// and taken as it was by the operator was said to be "merged" and "already in
// main" (trial thread 65, 2026-12-29). Each state is said as exactly what it is.
describe('what is said of finished work is only what is true', () => {
  const passed = delivery({
    stage: 'delivered',
    checks: 'passed',
    checkRuns: [{ name: 'checks', state: 'passed' }],
    review: 'passed',
    pushedAt: at(1),
  });
  const elsewhere = delivery({
    repo: 'two-trial',
    stage: 'delivered',
    prNumber: null,
    prUrl: null,
    checks: null,
    reason: TAKEN_AS_IS,
    pushedAt: at(1),
  });
  const local = delivery({
    repo: 'notes',
    tree: '/work/t9/notes',
    stage: 'delivered',
    prNumber: null,
    prUrl: null,
    checks: null,
    reason: NOWHERE,
  });
  const merged = delivery({ ...passed, reason: `${MERGED_INTO}main` });

  it('says an open pull request is open and not merged, with its checks and review', () => {
    const words = deliveryWords(passed);
    expect(words).toContain('pull request #12');
    expect(words).toContain('is open, not merged');
    expect(words).toContain('CI passed (1 checks)');
    expect(words).toContain('review passed');
  });

  it('never says merged of work pushed to a remote that is not GitHub and taken as it is', () => {
    const words = deliveryWords(elsewhere);
    expect(words).toBe(
      'pushed to a remote that is not GitHub, on the branch mycroft/t9-docs; no pull request, checks or review, and not merged; taken as it is by you',
    );
    const [line] = lookAtLines(content({ deliveries: [elsewhere], files: [] }));
    expect(line).toMatch(/^- two-trial: pushed to a remote that is not GitHub/);
    expect(line).not.toMatch(/(^|[^t] )merged/);
    expect(deliveredText(elsewhere)).not.toMatch(/is delivered|(^|[^t] )merged/);
  });

  it('says work in a repo with no remote is committed here, and that there is nowhere to push it', () => {
    expect(deliveryWords(local)).toBe(
      'committed in /work/t9/notes on the branch mycroft/t9-docs; the repo has no remote, so there is nowhere to push it, and nothing is merged',
    );
    expect(localText(local)).toContain('committed in /work/t9/notes');
    expect(localText(local)).toContain('there is nowhere to push it');
  });

  it('says merged only of a branch the record says is merged', () => {
    expect(deliveryWords(merged)).toContain('is merged into main');
    for (const d of [passed, elsewhere, local])
      expect(deliveryWords(d)).not.toContain('is merged into');
  });

  it('tells the model each repo as it stands, and to say no more', () => {
    const happened = handoverHappened(content({ deliveries: [passed, elsewhere, local] }));
    expect(happened).not.toContain('every repo it changed is delivered');
    expect(happened).toContain('Say of a repo only what its line says');
    expect(happened).toContain('two-trial: pushed to a remote that is not GitHub');
    expect(happened).toContain('notes: committed in /work/t9/notes');
  });

  it('offers to merge only when there is an open pull request', () => {
    expect(canMerge([passed, local])).toBe(true);
    expect(canMerge([elsewhere, local])).toBe(false);
    expect(canMerge([merged])).toBe(false);
    expect(handoverChoices(true).map((c) => c.core)).toEqual(['merge', 'change', 'not_now']);
    expect(handoverChoices(false).map((c) => c.core)).toEqual(['change', 'not_now']);
    // With nothing to merge, no choice speaks of merging.
    for (const c of handoverChoices(false)) expect(c.detail).not.toMatch(/merge/i);
  });

  it('writes steps to check only for what there is to open', () => {
    const text = handoverText(content({ deliveries: [local], files: [] }), null);
    expect(text).not.toContain('pull request');
    expect(text).toContain('git -C /work/t9/notes log');
  });
});

describe('the whole want, for the independent review', () => {
  const steps: WantStep[] = [
    { key: 's1', title: 'Add the table', state: 'done', ask: 'Add a table.', repos: ['core'] },
    { key: 's2', title: 'Add the screen', state: 'waiting', ask: 'Add a screen.', repos: ['core'] },
    { key: 's3', title: 'Write notes', state: 'done', ask: 'Write notes.', repos: [] },
    { key: 's4', title: 'Old idea', state: 'cancelled', ask: 'Drop me.', repos: ['core'] },
  ];
  const brief = { summary: 'A catalogue.', wants: 'A table and a screen for it.' };

  it('gives the brief, what changed it and every step with where it stands', () => {
    const text = wholeWant({ brief, amendments: ['Use British spelling.'], steps, repo: 'core' });
    expect(text).toContain(
      'What the operator wants from it, as it stands now: A table and a screen',
    );
    expect(text).toContain('1. Use British spelling.');
    expect(text).toContain('- s1 (done; in core) Add the table: Add a table.');
    expect(text).toContain('- s3 (done; plain files, no repo) Write notes');
    expect(text).toContain('- s4 (dropped: no longer wanted; in core) Old idea');
  });

  it('allows a partial change only where steps are still to come for that repo', () => {
    expect(stepsToCome(steps, 'core').map((s) => s.key)).toEqual(['s2']);
    expect(wholeWant({ brief, amendments: [], steps, repo: 'core' })).toContain(
      'Steps still to come for the repo core: s2.',
    );
    const done = steps.map((s) => (s.key === 's2' ? { ...s, state: 'done' } : s));
    expect(wholeWant({ brief, amendments: [], steps: done, repo: 'core' })).toContain(
      'No step is still to come for the repo core: everything asked of core above should be in this change. Name anything that is missing.',
    );
  });

  it('says everything asked should be there when the work has no plan', () => {
    expect(wholeWant({ brief, amendments: [], steps: [], repo: 'core' })).toContain(
      'everything asked of the repo core above should be in this change',
    );
    expect(wholeWant({ brief: null, amendments: [], steps: [], repo: 'core' })).toBeNull();
  });
});

describe("merging on the operator's word", () => {
  const passed = delivery({ stage: 'delivered', checks: 'passed', review: 'passed' });

  it('says a finished delivery is finished, and offers the merge only while its pull request is open', () => {
    expect(deliveredText(passed)).toMatch(/^Delivery of the work in emagineer-core has finished: /);
    expect(deliveredText(passed)).toContain('Say "merge it" and I will merge it.');
    const merged = delivery({ ...passed, reason: `${MERGED_INTO}main` });
    expect(deliveredText(merged)).toBe(
      'Delivery of the work in emagineer-core has finished: pull request #12 (https://github.com/o/emagineer-core/pull/12) is merged into main.',
    );
    expect(deliveredText(merged)).not.toMatch(/as far as/);
  });

  it('merges only a delivery that is over with its pull request open', () => {
    expect(readyToMerge(passed)).toBe(true);
    expect(readyToMerge(delivery({ ...passed, reason: `${MERGED_INTO}main` }))).toBe(false);
    expect(readyToMerge(delivery({ ...passed, prNumber: null }))).toBe(false);
    expect(readyToMerge(delivery({ stage: 'checks_running' }))).toBe(false);
    expect(readyToMerge(delivery({ stage: 'stuck', reason: 'git push failed' }))).toBe(false);
  });

  it("reads the go kept among a brief's changes: a standing one first, then one for now", () => {
    expect(mergeGoOf(['Changed the title.'])).toBeNull();
    expect(mergeGoOf([MERGE_GO_ONCE])).toEqual({ kind: 'once', pr: null });
    expect(mergeGoOf([onceGo(649)])).toEqual({ kind: 'once', pr: 649 });
    expect(mergeGoOf([onceGo(649), onceGo(null)])).toEqual({ kind: 'once', pr: null });
    expect(mergeGoOf([onceGo(649), MERGE_GO_ALWAYS])).toEqual({ kind: 'always', pr: null });
  });

  it('no longer reads a go that is spent or was taken back', () => {
    expect(mergeGoOf([spentGo(onceGo(649))])).toBeNull();
    expect(mergeGoOf([spentGo(MERGE_GO_ALWAYS)])).toBeNull();
    expect(spentGo(MERGE_GO_ALWAYS)).toContain('took back');
  });

  it('says what is waited for, and what waits on the operator', () => {
    expect(mergeWaitingText([passed])).toEqual([]);
    expect(mergeWaitingText([delivery({ stage: 'checks_running' })])[0]).toContain(
      'I will merge it as soon as it has passed, without asking again',
    );
    expect(
      mergeWaitingText([delivery({ stage: 'stuck', reason: 'git push failed' })])[0],
    ).toContain('waits for your choice');
    expect(mergeWaitingText([delivery({ stage: 'stuck', reason: HELD })])[0]).toContain(
      'left as it is at your word',
    );
  });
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

  it('is at rest while a piece only waits for the merge of what the repo holds', () => {
    expect(atRest([piece('done'), piece('waiting', { afterMerge: true })], 'core')).toBe(true);
    // Once it is being started, or is under way, it is at the repo like any other.
    expect(
      atRest([piece('done'), piece('waiting', { afterMerge: true, starting: true })], 'core'),
    ).toBe(false);
    expect(atRest([piece('done'), piece('working', { afterMerge: true })], 'core')).toBe(false);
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

  it('takes no notice of a failed or stopped piece that left the repo as it found it', () => {
    const failed = piece('problem', { finishedAt: at(5), untouched: ['core'] });
    expect(atRest([piece('done'), failed], 'core')).toBe(true);
    const stopped = piece('set_aside', { finishedAt: at(5), untouched: ['core'] });
    expect(atRest([piece('done'), stopped], 'core')).toBe(true);
    // It left another repo alone, not this one.
    const elsewhere = piece('problem', { finishedAt: at(5), untouched: ['app'] });
    expect(atRest([piece('done'), elsewhere], 'core')).toBe(false);
    // Nothing finished before it: there is no finished work to take.
    expect(atRest([failed], 'core')).toBe(false);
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
    // The work was taken back out of the branch: nothing is left to ask about.
    expect(isSettled({ stage: 'stuck', reason: GONE })).toBe(true);
    expect(deliveryLine(delivery({ stage: 'stuck', reason: GONE }))).toContain('nothing is left');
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
  outputs: 0,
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

  it('hands over work that touched no repo when it made something, and only then', () => {
    // Files were made: handed over, with what was made and where.
    expect(handoverDue(facts({ deliveries: [], outputs: 2 }))).toBe(true);
    // It only answered questions: nothing to hand over.
    expect(handoverDue(facts({ deliveries: [], outputs: 0 }))).toBe(false);
    // Still at work, or a question open: not yet.
    expect(
      handoverDue(
        facts({
          deliveries: [],
          outputs: 2,
          items: [
            { id: 1, state: 'done' },
            { id: 2, state: 'working' },
          ],
        }),
      ),
    ).toBe(false);
    expect(handoverDue(facts({ deliveries: [], outputs: 2, questions: 1 }))).toBe(false);
    // Once for what it stands on.
    const first = facts({ deliveries: [], outputs: 2 });
    expect(handoverDue({ ...first, last: handoverSignature(first) })).toBe(false);
  });

  it('hands over a thread whose only repo has no remote', () => {
    const local = [{ id: 1, stage: 'delivered', reason: NOWHERE, headSha: 'aaa', reviewSha: null }];
    expect(handoverDue(facts({ deliveries: local }))).toBe(true);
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
      '- [emagineer-core: pull request #12](https://github.com/o/emagineer-core/pull/12): open, not merged; CI passed (1 checks); review passed',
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
        deliveries: [
          delivery({
            stage: 'delivered',
            review: 'failed',
            checks: 'passed',
            reason: TAKEN_AS_IS,
          }),
        ],
      }),
    );
    expect(line).toContain('open, not merged');
    expect(line).toContain('review failed; taken as it is by you');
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

describe('a pull request found to conflict with its base', () => {
  const back = {
    why: 'merge',
    detail: 'GitHub reports it as conflicting.',
    conflict: true,
  } as const;

  it('becomes the same piece of work a failed merge does, saying nobody tried to merge', () => {
    const order = fixOrder(delivery(), back);
    expect(order.title).toBe('Fix: bring emagineer-core up to date with main');
    expect(order.ask).toContain('conflicts with main');
    expect(order.ask).not.toContain('could not be merged');
    expect(order.ask).toContain('merge origin/main into it');
    expect(fixOrder(delivery(), { why: 'merge', detail: 'x' }).ask).toContain(
      'could not be merged into main',
    );
  });

  it('is told to the operator in one line', () => {
    const said = sentBackText(delivery(), back, 'Fix: bring emagineer-core up to date with main');
    expect(said).toContain('now conflicts with main');
    expect(said).toContain('"Fix: bring emagineer-core up to date with main"');
    expect(said.split('\n')).toHaveLength(1);
  });

  it('reads as what it is while it is being brought up to date', () => {
    const fixing = delivery({ stage: 'built', reason: CONFLICT_FIX });
    expect(deliveryWords(fixing)).toBe(
      'pull request #12 conflicts with main, being brought up to date',
    );
    // Not offered for merging, and not handed over, while that is under way.
    expect(canMerge([fixing])).toBe(false);
    expect(inMotion(fixing)).toBe(true);
  });
});
