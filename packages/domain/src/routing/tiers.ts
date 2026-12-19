import type { AgentPurpose } from '@app/shared/agentSession/agentSession.constants.js';

// Which model runs a piece of work, from records before any model is asked.
// The operator keeps, for each purpose, the models preferred for it in tiers:
// tier 1 is tried first. One model in the tier that applies is the answer with
// no inference at all; several are put to the router's judge, which then chooses among
// those only. A model whose account is past its spill point is passed over
// when a later tier has one that is not. Pure, so the rules can be tested.

export interface Preference {
  /** The model's name in the catalogue. */
  model: string;
  tier: number;
}
export interface Option {
  name: string;
  /** Its calls count against an account that is past its spill point. */
  spilling: boolean;
}

export type Choice =
  /** One model, with no model asked. */
  | { pick: string; why: string }
  /** The router's judge chooses among these. */
  | { ask: string[]; why: string }
  /** Nothing is preferred for this work: the router's judge reads the whole catalogue, as before. */
  | { open: true };

const list = (names: string[]) => names.join(', ');

/**
 * `preferences` are the active ones for the work's purpose; `options` the
 * enabled models. `spill` says, in words, which account is past its point and
 * by how much, for the reason that is recorded.
 */
export function choose(
  purpose: AgentPurpose | null,
  preferences: Preference[],
  options: Option[],
  spill: string | null,
): Choice {
  const byName = new Map(options.map((o) => [o.name, o]));
  const usable = preferences.filter((p) => byName.has(p.model));
  if (purpose === null || usable.length === 0) return { open: true };
  const tiers = [...new Set(usable.map((p) => p.tier))].sort((a, b) => a - b);
  const inTier = (tier: number) => usable.filter((p) => p.tier === tier).map((p) => p.model);
  const top = tiers[0] as number;
  const answer = (tier: number, why: string): Choice => {
    const models = inTier(tier);
    return models.length === 1 && models[0] ? { pick: models[0], why } : { ask: models, why };
  };
  const spilling = (name: string) => byName.get(name)?.spilling === true;
  if (!inTier(top).some(spilling))
    return answer(top, `Preferred for ${purpose} work, tier ${top}: ${list(inTier(top))}.`);
  // The first tier down that has a model whose account still has room, and
  // only those models of it.
  for (const tier of tiers) {
    const free = inTier(tier).filter((name) => !spilling(name));
    if (free.length === 0) continue;
    const why = `${spill ?? 'An account is past its spill point'}, so ${purpose} work goes to ${list(free)} (tier ${tier}) and not ${list(inTier(top).filter(spilling))}.`;
    return free.length === 1 && free[0] ? { pick: free[0], why } : { ask: free, why };
  }
  return answer(
    top,
    `${spill ?? 'An account is past its spill point'}, but no model on another account is preferred for ${purpose} work, so it stays on tier ${top}: ${list(inTier(top))}.`,
  );
}

// The order Mycroft starts with. A STARTING ORDER, NOT TESTED: the operator
// asked for tiers to be developed and learned by testing (2026-12-19); these
// only put into records what the catalogue's guidance already said, so there
// is something to test against. Models are named as the starting catalogue
// names them; one that is not in the catalogue is left out.
export const STARTING_TIERS: Record<AgentPurpose, string[][]> = {
  research: [['haiku'], ['sonnet']],
  plan: [['opus'], ['fable', 'sonnet']],
  build: [['sonnet', 'opus'], ['fable'], ['haiku']],
  test: [['sonnet'], ['haiku']],
  review: [['opus'], ['sonnet']],
  challenge: [['opus'], ['fable']],
  arbitrate: [['opus'], ['fable']],
  analyze: [['haiku'], ['sonnet']],
  introspect: [['opus'], ['sonnet']],
  operate: [['sonnet'], ['opus']],
  coordinate: [['sonnet'], ['opus']],
};

// A local model is free, so it is where work should go when it will do. It is
// put forward for the work its guidance names, as a proposal: nothing has yet
// shown it does that work well enough, and the operator switches it on.
export const PROPOSED_LOCAL: { purpose: AgentPurpose; tier: number; runtime: string }[] = [
  { purpose: 'research', tier: 1, runtime: 'openai_compatible' },
];
