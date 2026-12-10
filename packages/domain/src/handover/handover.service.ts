import type { Actor } from '@hodor/core';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { parkedItemService } from '../parkedItem/parkedItem.service.js';
import { sessionEventService } from '../sessionEvent/sessionEvent.service.js';
import { clipLine, firstLine, gitFacts, needsFrom, type HandoverFacts } from './handover.js';

// PLACEHOLDER, not measured: how far back in a session's log to look for the
// last thing a person asked it. Enough to cover a turn with many tool calls.
const LOOK_BACK = 100;

const PROMPT_EVENTS = new Set(['hook.UserPromptSubmit', 'harness.prompt']);

export const handoverService = {
  /**
   * A session's turn has ended and it is going idle: write down where it
   * stands and what it wants, and release anything parked until now. The
   * caller has already stored the reply as the session's last message.
   */
  async turnEnded(
    sessionId: number,
    input: { reply: string | null; failed: boolean },
    actor: Actor,
  ): Promise<void> {
    const session = await agentSessionService.findById(sessionId);
    if (!session) return;
    const events = await sessionEventService.findLatestForSession(sessionId, LOOK_BACK);
    const asked = events
      .filter((e) => PROMPT_EVENTS.has(e.type))
      .map((e) => (e.payload as { prompt?: unknown } | null)?.prompt)
      .find((p): p is string => typeof p === 'string' && !p.startsWith('<mycroft-message'));
    const facts: HandoverFacts = {
      lastAsk: asked ? clipLine(asked.trim()) : null,
      lastSaid: firstLine(input.reply),
      ...(await gitFacts(session.cwd, session.createdAt)),
    };
    // A need raised during the turn (a permission prompt) outlives the turn's
    // own words only if the turn did not end cleanly on something else.
    const read = needsFrom(input);
    await agentSessionService.update(
      sessionId,
      { handover: facts, needs: read.needs, needsNote: read.needsNote },
      actor,
    );
    await parkedItemService.sessionWentIdle(sessionId, actor);
  },
};
