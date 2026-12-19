import { describe, expect, it } from 'vitest';
import { AGENT_PURPOSE } from '@app/shared/agentSession/agentSession.constants.js';
import { choose, STARTING_TIERS } from './tiers.js';

const opt = (name: string, spilling = false) => ({ name, spilling });
const pref = (model: string, tier: number) => ({ model, tier });

describe('preference tiers', () => {
  it('leaves it to the judge when the work has no purpose or nothing is preferred for it', () => {
    expect(choose(null, [pref('haiku', 1)], [opt('haiku')], null)).toEqual({ open: true });
    expect(choose('build', [], [opt('haiku')], null)).toEqual({ open: true });
    // A preferred model that is not enabled is no preference at all.
    expect(choose('build', [pref('gone', 1)], [opt('haiku')], null)).toEqual({ open: true });
  });

  it('answers from the records when the top tier holds one model', () => {
    const got = choose(
      'research',
      [pref('haiku', 1), pref('sonnet', 2)],
      [opt('haiku'), opt('sonnet')],
      null,
    );
    expect(got).toMatchObject({ pick: 'haiku' });
  });

  it('puts a tier of several to the judge, and only that tier', () => {
    const got = choose(
      'build',
      [pref('sonnet', 1), pref('opus', 1), pref('fable', 2)],
      [opt('sonnet'), opt('opus'), opt('fable')],
      null,
    );
    expect(got).toMatchObject({ ask: ['sonnet', 'opus'] });
  });

  it('moves to the first tier with room when the top tier’s account is past its spill point', () => {
    const got = choose(
      'research',
      [pref('haiku', 1), pref('sonnet', 2), pref('qwen-local', 3)],
      [opt('haiku', true), opt('sonnet', true), opt('qwen-local')],
      'Emagineer Anthropic 02 is at 85% of its week',
    );
    expect(got).toMatchObject({ pick: 'qwen-local' });
    expect('why' in got && got.why).toMatch(/85% of its week/);
  });

  it('prefers a model with room in the same tier over moving down', () => {
    const got = choose(
      'research',
      [pref('haiku', 1), pref('qwen-local', 1), pref('sonnet', 2)],
      [opt('haiku', true), opt('qwen-local'), opt('sonnet', true)],
      null,
    );
    expect(got).toMatchObject({ pick: 'qwen-local' });
  });

  it('stays where it is, and says so, when nothing with room is preferred', () => {
    const got = choose('plan', [pref('opus', 1)], [opt('opus', true)], 'A is at 90% of its week');
    expect(got).toMatchObject({ pick: 'opus' });
    expect('why' in got && got.why).toMatch(/no model on another account/);
  });

  it('starts with an order for every purpose', () => {
    for (const purpose of AGENT_PURPOSE) expect(STARTING_TIERS[purpose].length).toBeGreaterThan(0);
  });
});
