import { type Actor, createSystemActor } from '@hodor/core';
import { dayStart, readOperatorSettings } from '@app/shared/setting/operatorSettings.js';
import { backlogLine, capacityLines, placesFree } from '@app/shared/thread/capacityLines.js';
import { authService } from '../auth/auth.service.js';
import { limitsService } from '../limits/limits.service.js';
import { loadService } from '../node/load.service.js';
import { quotaService } from '../quota/quota.service.js';
import { settingService } from '../setting/setting.service.js';
import { threadService } from '../thread/thread.service.js';
import { threadEntryService } from '../threadEntry/threadEntry.service.js';
import { ROOM_TITLE, roomWords, shouldSayRoom } from './roomNotice.js';

// Tells the operator, unasked, that there is room for more work: see
// roomNotice.ts for when. It is looked at each time a node's load is read.
// The telling is a thread of the operator's that Mycroft opened, marked as
// needing them; said again on a later day, the same thread is used while it is
// still open, so these do not pile up.

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  system ??= createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

let looking = false;

export const roomNoticeService = {
  async check(now = new Date()): Promise<'said' | 'quiet'> {
    if (looking) return 'quiet';
    looking = true;
    try {
      const capacity = await limitsService.capacity();
      const backlog = await threadEntryService.countOpen();
      const last = await threadService.findLatestFromMycroft(ROOM_TITLE);
      // The day is the day of whoever typed last: their start of day and zone.
      const typist = await threadEntryService.lastTypedBy();
      const settings = readOperatorSettings(await settingService.forUser(typist));
      const places = placesFree(capacity);
      const kept = backlogLine(backlog);
      if (
        !shouldSayRoom({
          places,
          kept,
          lastSaidAt: last ? (last.lastActivityAt ?? last.createdAt) : null,
          dayBegan: dayStart(now, settings),
        }) ||
        kept === null
      )
        return 'quiet';
      const words = roomWords(
        places,
        kept,
        capacityLines(
          {
            ...capacity,
            quotas: await quotaService.standing(),
            nodes: await loadService.standing(),
          },
          now,
        ),
      );
      const actor = await systemActor();
      if (last && last.closedAt === null) {
        await threadService.update(last.id, { attention: words, lastActivityAt: now }, actor);
        await threadService.announce(last.id);
      } else {
        const made = await threadService.create(
          {
            title: ROOM_TITLE,
            // Named by Mycroft for what it is; not to be renamed from its contents.
            titledByOperator: true,
            pinOrder: null,
            project_id: null,
            standing: false,
            summary: null,
            lastActivityAt: now,
            closedAt: null,
            parent_id: null,
            relation: null,
            splitFrom: null,
            splitBy: null,
            owner: 'operator',
            model: null,
            origin: 'mycroft',
            origin_session_id: null,
            purpose: null,
            kind: 'work',
            helperKey: null,
            attention: words,
            stoppedAt: null,
            seenAt: null,
            resultWakes: false,
          },
          actor,
        );
        await threadService.announce(made.id);
      }
      await threadService.announce(0);
      return 'said';
    } finally {
      looking = false;
    }
  },
};
