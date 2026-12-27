import { describe, expect, it } from 'vitest';
import { PacketDetailsSchema } from '@app/shared/resultPacket/resultPacket.schemas.js';
import { packetText, standingResult } from './packets.js';
import { adjustmentLines, DIFF_CAP, readReviewAnswer, reviewQuestion } from './reviewer.js';

describe('reading the review', () => {
  it('keeps a well-formed answer', () => {
    const a = readReviewAnswer({
      verdict: 'failed',
      summary: 'The button is not wired.',
      findings: [{ severity: 'blocker', where: 'Form.tsx', issue: 'onClick missing' }],
    });
    expect(a.verdict).toBe('failed');
    expect(a.findings).toEqual([
      { severity: 'blocker', where: 'Form.tsx', issue: 'onClick missing' },
    ]);
  });

  it('takes a pass that lists a blocker as a fail', () => {
    const a = readReviewAnswer({
      verdict: 'passed',
      summary: 's',
      findings: [{ severity: 'blocker', issue: 'x' }],
    });
    expect(a.verdict).toBe('failed');
  });

  it('keeps adjustments to the request and unchecked things apart from findings', () => {
    const a = readReviewAnswer({
      verdict: 'passed',
      summary: 's',
      findings: [],
      adjustments: [{ what: 'Kept news in.', why: 'Dated, not browsed.' }],
      unchecked: ['speed on the full catalogue'],
    });
    expect(a.verdict).toBe('passed');
    expect(a.adjustments).toEqual([{ what: 'Kept news in.', why: 'Dated, not browsed.' }]);
    expect(a.unchecked).toEqual(['speed on the full catalogue']);
    expect(
      adjustmentLines(
        {
          summary: 's',
          findings: [{ severity: 'concern', issue: 'x' }],
          adjustments: a.adjustments,
        },
        '2.',
      ),
    ).toEqual(['2.2. **adjusted**: Kept news in. Why: Dated, not browsed.']);
  });

  it('fails closed to unsure on anything it cannot read', () => {
    expect(readReviewAnswer(null).verdict).toBe('unsure');
    expect(readReviewAnswer({ verdict: 'great', summary: 's', findings: [] }).verdict).toBe(
      'unsure',
    );
    expect(readReviewAnswer({ verdict: 'passed', summary: '', findings: [] }).verdict).toBe(
      'unsure',
    );
  });

  it('says when the diff was cut off', () => {
    const q = reviewQuestion({
      thread: 't',
      repo: 'r',
      branch: 'b',
      asks: ['do it'],
      rules: [],
      instructions: null,
      report: null,
      checks: [],
      stat: '',
      diff: 'x'.repeat(DIFF_CAP + 10),
    });
    expect(q).toContain('cut off here: 10 more characters');
    expect(q).toContain('the repo has no CI checks');
  });

  it('gives the diff of each repo the work spans', () => {
    const q = reviewQuestion({
      thread: 't',
      repo: 'core',
      branch: 'b',
      others: [{ repo: 'app', branch: 'b2', stat: '1 file', diff: '+ app change' }],
      asks: [],
      rules: [],
      instructions: null,
      report: null,
      checks: [],
      stat: '',
      diff: '+ core change',
    });
    expect(q).toContain('<diff repo="core">');
    expect(q).toContain('<diff repo="app" branch="b2">\n+ app change');
  });
});

describe('packets', () => {
  const p = {
    id: 3,
    thread_id: 9,
    kind: 'result' as const,
    summary: 'Done.',
    body: 'Long write-up',
    details: { findings: ['A matters'], changes: ['c1'], next: 'merge it' },
  };

  it('always carries findings and next, and points at the rest', () => {
    const text = packetText(p);
    expect(text).toContain('Result (packet 3 of thread 9): Done.');
    expect(text).toContain('- A matters');
    expect(text).toContain('Next: merge it');
    expect(text).not.toContain('c1');
    expect(text).toContain('read_packets with thread_id 9');
    expect(packetText(p, true)).toContain('Long write-up');
  });

  it('stands on the newest result, not on progress', () => {
    const rows = [
      { id: 1, kind: 'result' as const },
      { id: 2, kind: 'progress' as const },
      { id: 3, kind: 'blocked' as const },
    ];
    expect(standingResult(rows)?.id).toBe(1);
    expect(standingResult([{ id: 2, kind: 'progress' as const }])).toBeNull();
  });

  it('refuses fields the contract does not have', () => {
    expect(PacketDetailsSchema.safeParse({ findings: ['x'] }).success).toBe(true);
    expect(PacketDetailsSchema.safeParse({ finding: ['x'] }).success).toBe(false);
  });
});
