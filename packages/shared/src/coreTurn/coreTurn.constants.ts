// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the coreTurn table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

// `delivery`: Mycroft took finished work a step on its way (pushed it, opened
// its pull request, sent it back to be fixed). `handover`: everything is done
// and delivered, and the thread is handed to the operator to look at.
// `plan`: a step of the thread's plan failed or was set aside, and the
// operator is asked what to do about it. `message`: a worker sent Mycroft a
// message while doing its piece (send_message to "mycroft"), in place of or
// before handing in its result.
export const CORE_TURN_TRIGGER = [
  'line',
  'packet',
  'answer',
  'stalled',
  'handover',
  'delivery',
  'plan',
  'message',
] as const;
export type CoreTurnTrigger = (typeof CORE_TURN_TRIGGER)[number];
