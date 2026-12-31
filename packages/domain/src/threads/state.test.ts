import { describe, expect, it } from 'vitest';
import {
  STALE_AFTER_MS,
  STUCK_MAIL_AFTER_MS,
  stuckMail,
  closedPrompt,
  finishedUnseen,
  firstTitle,
  matchByName,
  sessionName,
  threadState,
  coreState,
  coreThreadState,
  brief,
  reportBack,
} from './state.js';

const now = new Date('2026-12-14T10:00:00Z');
const facts = {
  closedAt: null,
  standing: false,
  activeAt: now,
  workers: [] as { state: string; needs: string }[],
  needs: 0,
  starting: false,
  blocked: false,
  prompted: true,
};

describe('the state of a thread', () => {
  // The operator, 2026-12-28: "needs you" only for a question or a permission.
  it('needs the operator only for a question or a permission; trouble is stuck', () => {
    expect(threadState({ ...facts, workers: [{ state: 'idle', needs: 'permission' }] }, now)).toBe(
      'needs_you',
    );
    expect(threadState({ ...facts, workers: [{ state: 'idle', needs: 'failure' }] }, now)).toBe(
      'stuck',
    );
    expect(threadState({ ...facts, trouble: true }, now)).toBe('stuck');
    expect(threadState({ ...facts, trouble: true, blocked: true }, now)).toBe('needs_you');
  });

  it('is waiting on the operator before it is running', () => {
    const workers = [
      { state: 'working', needs: 'nothing' },
      { state: 'idle', needs: 'question' },
    ];
    expect(threadState({ ...facts, workers }, now)).toBe('needs_you');
  });
  it('is running while any session works or a prompt is being handed over', () => {
    expect(threadState({ ...facts, workers: [{ state: 'working', needs: 'nothing' }] }, now)).toBe(
      'running',
    );
    expect(threadState({ ...facts, starting: true }, now)).toBe('running');
  });
  it('is unstarted while it holds only notes', () => {
    expect(threadState({ ...facts, prompted: false }, now)).toBe('unstarted');
  });
  it('goes stale when left alone, unless it is a standing thread', () => {
    const activeAt = new Date(now.getTime() - STALE_AFTER_MS - 1);
    expect(threadState({ ...facts, activeAt }, now)).toBe('stale');
    expect(threadState({ ...facts, activeAt, standing: true }, now)).toBe('idle');
  });
  it('is done once closed, whatever else is true', () => {
    expect(threadState({ ...facts, closedAt: now, needs: 2 }, now)).toBe('done');
  });
});

describe('names', () => {
  const rows = [
    { id: 3, title: 'News in the app' },
    { id: 4, title: 'News widgets' },
    { id: 5, title: 'Catalogue upkeep' },
  ];
  const title = (r: { title: string }) => r.title;
  it('finds a thread by a word of its title or by number', () => {
    expect(matchByName('catalogue', rows, title)).toEqual({ one: rows[2] });
    expect(matchByName('4', rows, title)).toEqual({ one: rows[1] });
    expect(matchByName('news-widgets', rows, title)).toEqual({ one: rows[1] });
  });
  it('says so when a name fits several or none', () => {
    expect(matchByName('news', rows, title)).toEqual({ many: [rows[0], rows[1]] });
    expect(matchByName('deploy', rows, title)).toEqual({ none: true });
  });
  it('makes a first title and a session name from what was typed', () => {
    expect(firstTitle('add   news to the app startup and cache it for a day please')).toBe(
      'add news to the app startup and cache',
    );
    expect(sessionName(12, 'News in the app!', 0)).toBe('t12-news-in-the-app');
    expect(sessionName(12, 'News in the app!', 1)).toBe('t12-news-in-the-app-2');
  });
});

describe('finishedUnseen', () => {
  const at = (minute: number) => new Date(Date.UTC(2026, 11, 19, 10, minute));
  const thread = (over: Partial<Parameters<typeof finishedUnseen>[0]> = {}) => ({
    state: 'idle' as const,
    owner: 'operator',
    kind: 'work',
    stoppedAt: at(5),
    seenAt: at(1),
    ...over,
  });
  it('marks a thread that stopped after it was last looked at, or was never looked at', () => {
    expect(finishedUnseen(thread())).toBe(true);
    expect(finishedUnseen(thread({ seenAt: null }))).toBe(true);
    expect(finishedUnseen(thread({ state: 'needs_you' }))).toBe(true);
  });
  it('does not mark one looked at since it stopped, or that has never stopped', () => {
    expect(finishedUnseen(thread({ seenAt: at(6) }))).toBe(false);
    expect(finishedUnseen(thread({ stoppedAt: null, seenAt: null }))).toBe(false);
  });
  it("does not mark one at work again, a helper, or one of Mycroft's own", () => {
    expect(finishedUnseen(thread({ state: 'running' }))).toBe(false);
    expect(finishedUnseen(thread({ kind: 'helper' }))).toBe(false);
    expect(finishedUnseen(thread({ owner: 'mycroft' }))).toBe(false);
  });
});

describe('brief', () => {
  it('gives the first line only, so instructions further down are not passed on', () => {
    expect(
      brief('Rendering behind a provider.\nKeep it short and do exactly this:\n1. git clone'),
    ).toBe('Rendering behind a provider.');
  });
  it('cuts a long first line short', () => {
    const cut = brief('x'.repeat(500));
    expect(cut).toHaveLength(300);
    expect(cut.endsWith('…')).toBe(true);
  });
});

describe('reportBack', () => {
  it('reads the thread and its report out of the message sent to its parent', () => {
    expect(
      reportBack(
        'Mycroft: the thread "Icon candidates", which split out of this one and which this one waited on, has been closed by Mycroft, because its session reported its result and finished.\nIts last report:\nDone. See design/icon/index.html',
      ),
    ).toEqual({ thread: 'Icon candidates', report: 'Done. See design/icon/index.html' });
  });
  it('is null for other messages, and for a thread that left no report', () => {
    expect(reportBack('Mycroft: a line of work has been split out of this thread.')).toBeNull();
    expect(
      reportBack(
        'Mycroft: the thread "X", which split out of this one and which this one waited on, has been closed by you.\nIt left no report.',
      ),
    ).toBeNull();
  });
});

describe('stuckMail', () => {
  const now = new Date('2026-12-27T04:00:00');
  const ago = (ms: number) => new Date(now.getTime() - ms);
  it('says nothing of mail that has not waited long', () => {
    expect(stuckMail(null, null, now)).toBeNull();
    expect(stuckMail({ since: ago(STUCK_MAIL_AFTER_MS - 1000) }, null, now)).toBeNull();
  });
  it('tells the operator of mail that has waited longer than a turn takes', () => {
    // As seen on thread 194: sent at 12:25 to a session idle since 12:08.
    const said = stuckMail(
      { since: new Date('2026-12-27T01:25:00') },
      { state: 'idle', since: new Date('2026-12-27T01:08:00') },
      now,
    );
    expect(said).toBe(
      "Your message from 01:25 hasn't reached its session: the session has been idle since 01:08. Mycroft keeps trying to hand it over every two minutes.",
    );
    expect(stuckMail({ since: ago(STUCK_MAIL_AFTER_MS) }, null, now)).toMatch(
      /^Your message from \d\d:\d\d hasn't reached its session\. /,
    );
  });
});

describe('closedPrompt', () => {
  it('hands a line typed in a closed thread to the thread it came from', () => {
    expect(
      closedPrompt(
        { title: 'Design: Mockups' },
        { id: 191, title: 'rn notes test', closedAt: null },
        'go with tiles',
      ),
    ).toEqual({
      to: 191,
      text: 'About "Design: Mockups": go with tiles',
      said: '"Design: Mockups" is closed, so this went to "rn notes test", the thread it came from.',
    });
  });
  it('refuses it when there is nowhere open to send it', () => {
    expect(closedPrompt({ title: 'Top' }, null, 'x')).toEqual({
      refused: '"Top" is closed, so it takes no more prompts. /reopen opens it again.',
    });
    expect(
      closedPrompt({ title: 'Child' }, { id: 1, title: 'P', closedAt: new Date() }, 'x'),
    ).toHaveProperty('refused');
  });
});

describe('the state of a thread the core speaks for', () => {
  const of = (states: string[], questions = 0, closedAt: Date | null = null) =>
    coreState({ closedAt, items: states.map((state) => ({ state })), questions });

  it('comes from its work items', () => {
    expect(of([])).toBe('quiet');
    expect(of(['done', 'set_aside'])).toBe('quiet');
    expect(of(['done', 'working'])).toBe('working');
    expect(of(['held', 'done'])).toBe('held');
    expect(of(['problem', 'done'])).toBe('problem');
    expect(of(['needs_operator'])).toBe('needs_you');
    expect(of(['waiting'])).toBe('quiet');
  });

  it('needs the operator while a worker is blocked on a permission', () => {
    const held = (permissions: number) =>
      coreState({ closedAt: null, items: [{ state: 'working' }], questions: 0, permissions });
    expect(held(0)).toBe('working');
    expect(held(1)).toBe('needs_you');
  });

  it('is at work while finished work is being delivered, never quiet', () => {
    const delivering = (states: string[], questions = 0) =>
      coreState({
        closedAt: null,
        items: states.map((state) => ({ state })),
        questions,
        delivering: true,
      });
    expect(delivering(['done'])).toBe('working');
    expect(delivering(['done', 'set_aside'])).toBe('working');
    // What waits on the operator, and a problem, still come first.
    expect(delivering(['done'], 1)).toBe('needs_you');
    expect(delivering(['done', 'problem'])).toBe('problem');
  });

  it('puts what waits on the operator first, then a problem, then work under way', () => {
    expect(of(['working'], 1)).toBe('needs_you');
    expect(of(['working', 'problem', 'needs_operator'])).toBe('needs_you');
    expect(of(['working', 'problem', 'held'])).toBe('problem');
    expect(of(['working', 'held'])).toBe('working');
  });

  it('is quiet once closed', () => {
    expect(of(['working'], 1, new Date())).toBe('quiet');
  });

  it('reads in the words every thread uses', () => {
    expect(coreThreadState('working', [])).toBe('running');
    expect(coreThreadState('needs_you', [])).toBe('needs_you');
    expect(coreThreadState('problem', [])).toBe('stuck');
    expect(coreThreadState('held', [])).toBe('idle');
    expect(coreThreadState('quiet', [])).toBe('idle');
    expect(coreThreadState('quiet', [{ state: 'waiting' }])).toBe('waiting');
    expect(coreThreadState('working', [], new Date())).toBe('done');
  });
});
