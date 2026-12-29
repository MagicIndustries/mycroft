import { describe, expect, it } from 'vitest';
import { PacketDetailsSchema } from '@app/shared/resultPacket/resultPacket.schemas.js';
import { packetText, standingResult } from './packets.js';
import {
  adjustmentLines,
  DIFF_CAP,
  fitDiffs,
  readReviewAnswer,
  REVIEWER_INSTRUCTIONS,
  reviewQuestion,
} from './reviewer.js';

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

  const base = {
    thread: 't',
    branch: 'b',
    asks: ['do it'],
    rules: [],
    instructions: null,
    report: null,
    checks: [],
    stat: '',
    notShownDir: '/tmp/r',
  };
  const file = (path: string, size: number) =>
    `diff --git a/${path} b/${path}\n${'+'.repeat(size)}\n`;

  it('never cuts a diff off: files that do not fit are listed, with where to read them', () => {
    const big = file('src/big.ts', DIFF_CAP);
    const { prompt, notShown } = reviewQuestion({
      ...base,
      repo: 'core',
      diff: `${file('src/a.ts', 10)}${big}${file('src/b.ts', 10)}`,
    });
    expect(prompt).not.toMatch(/cut off/);
    expect(prompt).toContain('diff --git a/src/a.ts');
    expect(prompt).toContain('diff --git a/src/b.ts');
    expect(prompt).not.toContain('diff --git a/src/big.ts');
    expect(prompt).toContain('- src/big.ts: /tmp/r/core/src/big.ts.diff');
    expect(notShown).toEqual([{ file: '/tmp/r/core/src/big.ts.diff', text: big }]);
    expect(prompt).toContain('the repo has no CI checks');
  });

  it('gives the whole want when the thread keeps one, and tells the reviewer to judge against it', () => {
    const whole =
      'What the operator wants: a table and a screen.\nNo step is still to come for the repo core.';
    const { prompt } = reviewQuestion({ ...base, repo: 'core', diff: file('a.ts', 5), whole });
    expect(prompt).toContain(`<whole-want>\n${whole}\n</whole-want>`);
    expect(prompt.indexOf('</work>')).toBeLessThan(prompt.indexOf('<whole-want>'));
    expect(reviewQuestion({ ...base, repo: 'core', diff: '' }).prompt).not.toContain(
      '<whole-want>',
    );
    expect(REVIEWER_INSTRUCTIONS).toContain('is not acceptable as "a first step"');
    expect(REVIEWER_INSTRUCTIONS).toContain('names what is missing');
  });

  it('gives the diff of each repo the work spans, within one budget', () => {
    const { prompt, notShown } = reviewQuestion({
      ...base,
      repo: 'core',
      others: [{ repo: 'app', branch: 'b2', stat: '1 file', diff: file('app.ts', 5) }],
      diff: file('core.ts', 5),
    });
    expect(prompt).toContain('<diff repo="core">\ndiff --git a/core.ts');
    expect(prompt).toContain('<diff repo="app" branch="b2">\ndiff --git a/app.ts');
    expect(notShown).toEqual([]);
    expect(
      fitDiffs([{ repo: 'x', branch: 'b', stat: '', diff: file('a', 20) }], 5)[0]?.notShown,
    ).toHaveLength(1);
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
