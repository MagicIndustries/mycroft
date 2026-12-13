import { describe, expect, it } from 'vitest';
import { decisionLine } from './wording.js';

const row = {
  id: 4,
  title: 'Ids are numbers',
  kind: 'rule',
  decision: 'Use bigint ids.',
  reviewNote: null,
};

describe('how a decision is told to a session', () => {
  it('says when the operator has not read it', () => {
    expect(decisionLine({ ...row, review: 'unreviewed' })).toContain('not yet reviewed');
  });
  it('warns a session off one marked wrong, with the note', () => {
    const line = decisionLine({ ...row, review: 'wrong', reviewNote: 'Legacy ids are strings.' });
    expect(line).toContain('do not follow it');
    expect(line).toContain('Legacy ids are strings.');
  });
});
