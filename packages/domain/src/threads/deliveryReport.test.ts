import { describe, expect, it } from 'vitest';
import {
  classify,
  noteMeans,
  type ReportDelivery,
  type ReportItem,
  reportDue,
  reportHeadline,
  reportSignature,
  reportText,
  splitAnswer,
} from './deliveryReport.js';

const delivered: ReportDelivery = {
  repo: 'emagineerRN',
  branch: 'mycroft/t9-form',
  tree: '/work/t9/emagineerRN',
  pushedAt: null,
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

  it('numbers every piece and point: what needs the operator first, then what to review', () => {
    const text = reportText('rn notes test', [
      item({ outputs: [{ label: 'web build', at: 'http://localhost:8081' }] }),
      item({
        thread_id: 2,
        title: 'Parts popup',
        state: 'idle',
        deliveries: [
          {
            ...delivered,
            stage: 'stuck',
            reason: 'the reviewer could not tell whether the work is right',
            reviewNotes: {
              summary: 'Unsure.',
              findings: [{ severity: 'concern', issue: 'search speed not measured' }],
              adjustments: [
                { what: 'Kept marks in news and calendars.', why: 'They are dated, not browsed.' },
              ],
              unchecked: ['on a device'],
            },
          },
        ],
      }),
      item({ thread_id: 3, title: 'Research', deliveries: [], result: 'Found the cause.' }),
    ]);
    expect(text).toContain(
      '"rn notes test": 1 ready to review, 1 needs you, 1 done with nothing to review.',
    );
    expect(text.indexOf('Needs you')).toBeLessThan(text.indexOf('Ready for you to review'));
    expect(text).toContain('1. **Parts popup** (thread 2): built, not delivered');
    expect(text).toContain('- 1.1 concern: search speed not measured');
    expect(text).toContain(
      '1.2 adjusted from your request: Kept marks in news and calendars. Why: They are dated, not browsed.',
    );
    expect(text).toContain('Not checked yet: on a device');
    expect(text).toContain('2. **Library button** (thread 1)');
    expect(text).toContain(
      'pull request #12 (https://github.com/o/r/pull/12) into main is open, not merged',
    );
    expect(text).toContain('- 2.1 concern (Form.tsx): no empty state');
    expect(text).not.toContain('naming');
    expect(text).toContain('To look at: web build: http://localhost:8081');
    expect(text).toContain('3. **Research** (thread 3)');
  });

  it('splits a numbered answer into notes for each piece, the rest for all', () => {
    const { all, each } = splitAnswer(
      '1: deliver it\n2.1 measure it on the full catalogue\n2) and keep news out\nthanks',
      [1, 2],
    );
    expect(each.get(1)).toBe('deliver it');
    expect(each.get(2)).toBe('measure it on the full catalogue\nand keep news out');
    expect(all).toBe('thanks');
    expect(splitAnswer('7: x', [1, 2]).all).toBe('7: x');
  });

  it('reads deliver, hold, or notes to send back', () => {
    expect(noteMeans('deliver it')).toBe('deliver');
    expect(noteMeans('hold for now')).toBe('hold');
    expect(noteMeans('keep news out')).toBe('send_back');
  });

  it('says what needs the operator in the headline', () => {
    expect(reportHeadline('t', [item({ state: 'needs_you', deliveries: [] })])).toBe(
      '"t": 1 needs you.',
    );
  });
});
