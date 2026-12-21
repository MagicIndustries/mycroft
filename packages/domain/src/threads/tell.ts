import type { Actor } from '@hodor/core';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { bridgeService } from '../bridge/bridge.service.js';
import { noteOwn } from '../orchestrator/own.js';
import { firstTitle } from './state.js';
import type { MessageRouteKind } from '@app/shared/messageRoute/messageRoute.constants.js';
import { routesService } from '../messaging/routes.service.js';

/** Tell the session working on a thread something, when it has one that is running. */
export async function tellThread(
  threadId: number,
  text: string,
  actor: Actor,
  // What it is, for the routing rules: they say whether the thread's session
  // is woken for it, told at the end of its turn, or left it for its next one.
  // `asked`: the session asked to be woken for this (an if_asked rule).
  route: { kind: MessageRouteKind; topic?: string | null; asked?: boolean } = { kind: 'notice' },
): Promise<boolean> {
  const sessions = await agentSessionService.findForThreads([threadId]);
  const live = [...sessions].reverse().find((s) => s.state !== 'ended' || s.asleep);
  if (!live) return false;
  const delivery = await routesService.deliveryFor(route.kind, route.topic ?? null, {
    working: live.state === 'working',
    asked: route.asked ?? false,
  });
  const sent =
    (await bridgeService.sendFromMycroft(live.id, text, actor, {
      delivery,
      kind: route.kind === 'result' ? 'message' : route.kind,
    })) !== null;
  void noteOwn({
    kind: 'tell_thread',
    thread_id: threadId,
    session_id: live.id,
    summary: `${delivery === 'keep' ? 'Kept for the next turn of' : delivery === 'turn_end' ? 'Told, at the end of its turn,' : 'Told'} the session ${live.title}: ${firstTitle(text.replace(/^Mycroft: /, ''))}`,
    failed: !sent,
  });
  return sent;
}
