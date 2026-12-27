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
    expect(text).toContain('Pieces: 3 (1 done, 1 working, 1 set aside for you)');
    expect(text).toContain('1. Audit tooling: done. Found three deploy paths.');
    expect(text).not.toContain('more');
    expect(text).toContain('2. Design process: set aside for you. Needs your choices.');
    expect(text).toContain('1. (in "Data plan") Accept the plan?');
    expect(text).toContain('Latest from its session (22:03): Drafted the runbook outline.');
  });
});
