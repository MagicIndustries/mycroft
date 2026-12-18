// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the orchestratorAction table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const ORCHESTRATOR_ACTION_KIND = [
  'title_thread',
  'answer_line',
  'check_draft',
  'start_session',
  'close_session',
  'deliver_message',
  'split_thread',
  'close_thread',
  'tell_thread',
  'bring_repo',
  'relay_merge',
  'update_checkout',
  'conflict',
  'risk_check',
  'route_model',
  'other',
] as const;
export type OrchestratorActionKind = (typeof ORCHESTRATOR_ACTION_KIND)[number];
