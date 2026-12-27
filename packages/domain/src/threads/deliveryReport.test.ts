import { describe, expect, it } from 'vitest';
import {
  classify,
  type ReportDelivery,
  type ReportItem,
  reportDue,
  reportHeadline,
  reportSignature,
  reportText,
} from './deliveryReport.js';

const delivered: ReportDelivery = {
  repo: 'emagineerRN',
  stage: 'delivered',
  headSha: 'h1',
  prNumber: 12,
  prUrl: 'https://github.com/o/r/pull/12',
  base: 'main',
  checks: 'passed',
  checkRuns: [{ name: 'test', state: 'passed' }],
  review: 'passed',
  reviewNotes: {
    summary: 'ok',
    findings: [
      { severity: 'concern', where: 'Form.tsx', issue: 'no empty state' },
      { severity: 'nit', issue: 'naming' },
    ],
  },
  reason: null,
};

const item = (over: Partial<ReportItem> = {}): ReportItem => ({
  thread_id: 1,
  title: 'Library button',
  state: 'done',
  closed: true,
  deliveries: [delivered],
  needs: null,
  result: 'Tapping the ticked library button now removes the build.',
  outputs: [],
  ...over,
});

describe('the delivery report', () => {
  it('sorts each piece by how far it got', () => {
    expect(classify(item())).toBe('delivered');
    expect(classify(item({ deliveries: [{ ...delivered, stage: 'checks_running' }] }))).toBe(
      'working',
    );
    expect(classify(item({ deliveries: [{ ...delivered, stage: 'stuck' }] }))).toBe('needs_you');
    expect(classify(item({ state: 'needs_you', deliveries: [] }))).toBe('needs_you');
    expect(classify(item({ state: 'unstarted', deliveries: [], closed: false }))).toBe('working');
    expect(classify(item({ deliveries: [] }))).toBe('done');
    expect(classify(item({ deliveries: [], closed: false, state: 'idle' }))).toBe('stopped');
  });

  it('is due only once nothing in the batch is still going', () => {
    const working = item({ thread_id: 2, state: 'running', closed: false, deliveries: [] });
    expect(reportDue([item(), working])).toBe(false);
    expect(reportDue([item(), item({ thread_id: 2, state: 'needs_you' })])).toBe(true);
    expect(reportDue([])).toBe(false);
  });

  it('is made again only when a piece or a commit changes', () => {
    const a = [item(), item({ thread_id: 2, deliveries: [] })];
    expect(reportSignature(a)).toBe(reportSignature([...a].reverse()));
    expect(reportSignature(a)).not.toBe(
      reportSignature([
        item({ deliveries: [{ ...delivered, headSha: 'h2' }] }),
        a[1] as ReportItem,
      ]),
    );
  });

  it('leads with what to review, its PR, concerns and things to look at, then what needs the operator', () => {
    const text = reportText('rn notes test', [
      item({ outputs: [{ label: 'web build', at: 'http://localhost:8081' }] }),
      item({
        thread_id: 2,
        title: 'Parts popup',
        state: 'idle',
        deliveries: [{ ...delivered, stage: 'stuck', reason: 'the review failed twice' }],
      }),
      item({ thread_id: 3, title: 'Research', deliveries: [], result: 'Found the cause.' }),
    ]);
    expect(text).toContain(
      '"rn notes test": 1 ready to review, 1 needs you, 1 done with nothing to review.',
    );
    expect(text.indexOf('Ready for you to review')).toBeLessThan(text.indexOf('Needs you'));
    expect(text).toContain('pull request #12 into main (https://github.com/o/r/pull/12)');
    expect(text).toContain('concern (Form.tsx): no empty state');
    expect(text).not.toContain('naming');
    expect(text).toContain('To look at: web build: http://localhost:8081');
    expect(text).toContain('built, not delivered: the review failed twice');
    expect(text).toContain('Next: review it, then say here which to merge');
  });

  it('says what needs the operator in the headline', () => {
    expect(reportHeadline('t', [item({ state: 'needs_you', deliveries: [] })])).toBe(
      '"t": 1 needs you.',
    );
  });
});
