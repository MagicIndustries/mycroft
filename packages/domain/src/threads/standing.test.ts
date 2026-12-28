import { describe, expect, it } from 'vitest';
import { asksForStatus, standingText } from './standing.js';

describe('where things stand', () => {
  it('knows a status question, and one that also asks for more', () => {
    expect(asksForStatus('where are we on the release pipeline stuff, whats happening')).toBe(
      'only',
    );
    expect(asksForStatus('status?')).toBe('only');
    expect(asksForStatus('what is it doing right now?')).toBe('only');
    expect(asksForStatus("what's it working on")).toBe('only');
    expect(
      asksForStatus(
        'where are we one the release pipeline stuff, whatsh appening, i was expecting to get your recommendations',
      ),
    ).toBe('also');
    expect(asksForStatus('add a button to the profile screen')).toBeNull();
    // Thread 204, 2026-12-28: an instruction that mentions progress is not a status question.
    expect(
      asksForStatus(
        'continue as guest would need to tell them they need to sign up or login to do anything like saving any preferences or progress',
      ),
    ).toBeNull();
    expect(asksForStatus('progress?')).toBe('only');
  });

  it('says what is happening, each piece, what waits on the operator, and the latest', () => {
    const text = standingText({
      title: 'Release pipeline',
      now: 'Nothing is running.',
      pieces: [
        {
          title: 'Audit tooling',
          state: 'done',
          result: 'Found three deploy paths.\nmore',
          reason: null,
        },
        {
          title: 'Design process',
          state: 'set_aside',
          result: null,
          reason: 'Needs your choices.',
        },
        { title: 'Bring together', state: 'started', result: null, reason: null },
      ],
      questions: [{ where: 'Data plan', question: 'Accept the plan?' }],
      delivered: ['mycroft: pull request #3, delivered'],
      latest: { text: 'Drafted the runbook outline.', at: '22:03' },
    });
    expect(text).toContain('Now: Nothing is running.');
    expect(text).toContain('**2 need you · 1 working · 1 done**');
    expect(text).toContain('| Status | Item | Detail |');
    expect(text).not.toContain('more');
    const rows = text
      .split('\n')
      .filter((l) => l.startsWith('| ') && !l.startsWith('| Status') && !l.startsWith('| ---'));
    // Still to do at the top, done at the foot.
    expect(rows).toEqual([
      '| **⚠ question for you** | **(in "Data plan") Accept the plan?** |  |',
      '| **⚠ set aside for you** | **Design process** | Needs your choices. |',
      '| ● working | Bring together |  |',
      '| ✓ done | Audit tooling | Found three deploy paths. |',
    ]);
    expect(text).toContain('Latest from its session (22:03): Drafted the runbook outline.');
  });

  it('keeps a cell to its first line, with its pipes escaped', () => {
    const text = standingText({
      title: 'T',
      now: 'x',
      pieces: [{ title: 'a | b', state: 'cancelled', result: null, reason: 'one\ntwo' }],
      questions: [],
      delivered: [],
      latest: null,
    });
    expect(text).toContain('| – left out | a \\| b | one |');
    expect(text).toContain('**1 left out**');
  });

  it('has no table when there is nothing to list', () => {
    const text = standingText({
      title: 'T',
      now: 'nothing is running in it right now.',
      pieces: [],
      questions: [],
      delivered: [],
      latest: null,
    });
    expect(text).not.toContain('| Status');
  });
});
