import type { Actor } from '@hodor/core';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { bridgeService } from '../bridge/bridge.service.js';
import { noteOwn } from '../orchestrator/own.js';
import { firstTitle } from './state.js';

/** Tell the session working on a thread something, when it has one that is running. */
export async function tellThread(
  threadId: number,
  text: string,
  actor: Actor,
  // False: kept for the session's next turn; it is not woken for it.
  { wake = true }: { wake?: boolean } = {},
): Promise<boolean> {
  const sessions = await agentSessionService.findForThreads([threadId]);
  const live = [...sessions].reverse().find((s) => s.state !== 'ended' || s.asleep);
  if (!live) return false;
  const sent = (await bridgeService.sendFromMycroft(live.id, text, actor, { wake })) !== null;
  void noteOwn({
    kind: 'tell_thread',
    thread_id: threadId,
    session_id: live.id,
    summary: `${wake ? 'Told' : 'Kept for the next turn of'} the session ${live.title}: ${firstTitle(text.replace(/^Mycroft: /, ''))}`,
    failed: !sent,
  });
  return sent;
}
