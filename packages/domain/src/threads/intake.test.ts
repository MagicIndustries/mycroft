import { describe, expect, it } from 'vitest';
import {
  BRING_TOGETHER,
  type IntakeAnswer,
  type IntakeItem,
  intakeText,
  looksLikeMany,
  planFrom,
} from './intake.js';

const item = (over: Partial<IntakeItem>): IntakeItem => ({
  key: 'a',
  title: 'A',
  ask: 'Do A.',
  source: '',
  verdict: 'ready',
  why: '',
  areas: [],
  depends_on: [],
  purpose: null,
  question: null,
  ...over,
});
const answer = (items: IntakeItem[], over: Partial<IntakeAnswer> = {}): IntakeAnswer => ({
  many: true,
  summary: 'Five tickets.',
  shared: '',
  combined: '',
  items,
  ...over,
});

describe('intake', () => {
  it('asks a model only when a line shows signs of a list', () => {
    expect(looksLikeMany('add a dark mode to the hub settings screen')).toBe(false);
    expect(looksLikeMany('fix the login bug')).toBe(false);
    expect(
      looksLikeMany('work through all the tickets for embricks, with renders, then one pr'),
    ).toBe(true);
    expect(looksLikeMany('- fix the icon\n- rename the panel')).toBe(true);
    expect(looksLikeMany('do #28 and #43 together')).toBe(true);
    expect(looksLikeMany('look at CORE-12 and CORE-19')).toBe(true);
    expect(looksLikeMany('go through the notes in ~/notes/ideas')).toBe(true);
  });

  it('holds what needs the operator, sets aside what is blocked or too big, and starts the rest', () => {
    const steps = planFrom(
      answer([
        item({ key: 'a' }),
        item({
          key: 'b',
          verdict: 'needs_you',
          why: 'which colour',
          question: { text: 'Which?', options: [{ label: 'Red' }] },
        }),
        item({ key: 'c', verdict: 'too_big', why: 'a redesign' }),
        item({ key: 'd', verdict: 'blocked', why: 'waits on hodor' }),
      ]),
    );
    expect(steps.map((s) => [s.key, s.state])).toEqual([
      ['a', 'waiting'],
      ['b', 'held'],
      ['c', 'set_aside'],
      ['d', 'set_aside'],
      [BRING_TOGETHER, 'waiting'],
    ]);
    expect(steps[1]?.question?.text).toBe('Which?');
    expect(steps.at(-1)?.dependsOn).toEqual(['a', 'b']);
  });

  it('puts pieces that change the same place one after the other, never in a loop', () => {
    const steps = planFrom(
      answer([
        item({ key: 'x', areas: ['packages/scene'] }),
        item({ key: 'y', areas: ['packages/scene/src/vendor'] }),
        item({ key: 'z', areas: ['rendering/addon'] }),
        item({ key: 'w', areas: ['./packages/scene/'], depends_on: [] }),
      ]),
    );
    const deps = Object.fromEntries(steps.map((s) => [s.key, s.dependsOn]));
    expect(deps['y']).toEqual(['x']);
    expect(deps['z']).toEqual([]);
    // w changes the same place as x and y, so it waits on both.
    expect(deps['w']).toEqual(['x', 'y']);
    expect(deps['x']).toEqual([]);
    expect(steps.find((s) => s.key === 'y')?.ordered).toEqual([
      'after x (packages/scene/src/vendor meets packages/scene)',
    ]);
  });

  it('does not order pieces that only share a top-level folder', () => {
    const steps = planFrom(
      answer([
        item({ key: 'catalogue', areas: ['src', 'src/screens/catalogue'] }),
        item({ key: 'profile', areas: ['src/screens/profile', 'app'] }),
        item({ key: 'names', areas: ['src/', 'app'] }),
      ]),
    );
    expect(steps.filter((s) => s.key !== 'bring-together').map((s) => s.dependsOn)).toEqual([
      [],
      [],
      [],
    ]);
  });

  it('carries the instruction for every piece into each ask, and names the combined result', () => {
    const steps = planFrom(
      answer([item({ key: 'a', source: 'embricks#28' }), item({ key: 'b' })], {
        shared: 'before and after renders for each',
        combined: 'one pull request',
      }),
    );
    expect(steps[0]?.ask).toContain('It comes from: embricks#28.');
    expect(steps[0]?.ask).toContain('before and after renders for each');
    expect(steps.at(-1)?.ask).toContain('one pull request');
    expect(intakeText(answer([]), steps)).toContain('a last step brings them together');
  });

  it('has no last step when only one piece goes ahead, and keeps keys unique and safe', () => {
    const steps = planFrom(
      answer([
        item({ key: 'Fix It!' }),
        item({ key: 'Fix It!', verdict: 'too_big' }),
        item({ key: BRING_TOGETHER, verdict: 'blocked' }),
      ]),
    );
    expect(steps.map((s) => s.key)).toEqual(['fix-it', 'fix-it-2', `${BRING_TOGETHER}-3`]);
  });
});
