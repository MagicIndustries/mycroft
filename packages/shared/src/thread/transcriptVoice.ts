// Who a line in a thread's history is for. The console draws each voice
// differently, so the operator can pick out what is speaking to them from what
// is only being recorded or happening in the background.
//
//   you         the operator's own lines
//   speaks      said to the operator: a session's reply or report, or
//               Mycroft's own answer on the general line
//   record      put on record: a decision, how a merge conflict ended, a
//               check on a risky action
//   background  everything else: sessions starting and stopping, news carried
//               between threads, messages between sessions

export const TRANSCRIPT_VOICE = ['you', 'speaks', 'record', 'background'] as const;
export type TranscriptVoice = (typeof TRANSCRIPT_VOICE)[number];

/** Kinds of thing Mycroft did whose line in a thread is a record, not background. */
export const RECORD_ACTIONS = ['conflict', 'risk_check'] as const;
/** Kinds of thing Mycroft did whose line in a thread is said to the operator. */
export const SPOKEN_ACTIONS = ['hold_work'] as const;

export function voiceOf(
  kind: string,
  where: {
    /** One of Mycroft's own actions: its kind. */
    action?: string;
    /** The general line, where what Mycroft says back is said to the operator. */
    general?: boolean;
    /**
     * A record that asked nothing of the operator and changed nothing: a risky
     * action let through by a check that was not theirs. Every one of those
     * on its own line drowned thread 194's conversation (2026-12-27).
     */
    routine?: boolean;
  } = {},
): TranscriptVoice {
  if (kind === 'prompt' || kind === 'note' || kind === 'later') return 'you';
  if (kind === 'reply' || kind === 'report') return 'speaks';
  if (kind === 'decision') return 'record';
  if (kind === 'mycroft') {
    if (where.action && (RECORD_ACTIONS as readonly string[]).includes(where.action))
      return where.routine ? 'background' : 'record';
    if (where.action && (SPOKEN_ACTIONS as readonly string[]).includes(where.action))
      return 'speaks';
    return where.general ? 'speaks' : 'background';
  }
  return 'background';
}
