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
  // A thread split out of another could not start: said in the thread it came from.
  'hold_work',
  // The operator answered a question a session asked, and what Mycroft did about it.
  'answer_question',
  // A session was about to ask what the operator had already answered; Mycroft gave it his answer.
  'settled_question',
  // A session grown past its size limit was replaced by a fresh one with a handover.
  'replace_session',
  // A plan of steps was drafted, finished or stopped (threads/plans.service.ts).
  'plan',
  // Areas of a project were proposed, or a thread joined a project by the files it changed.
  'project_areas',
  // The done gate moved a thread's work on: pushed it, opened its pull request,
  // read its checks, had it reviewed, or found it delivered (threads/delivery.service.ts).
  'delivery',
  'other',
] as const;
export type OrchestratorActionKind = (typeof ORCHESTRATOR_ACTION_KIND)[number];
