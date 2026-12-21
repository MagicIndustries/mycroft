import { type Actor, createSystemActor } from '@hodor/core';
import { dayStart, readOperatorSettings } from '@app/shared/setting/operatorSettings.js';
import { backlogLine, capacityLines, placesFree } from '@app/shared/thread/capacityLines.js';
import { authService } from '../auth/auth.service.js';
import { limitsService } from '../limits/limits.service.js';
import { loadService } from '../node/load.service.js';
import { quotaService } from '../quota/quota.service.js';
import { settingService } from '../setting/setting.service.js';
import { noticeService } from '../notice/notice.service.js';
import { threadService } from '../thread/thread.service.js';
import { threadEntryService } from '../threadEntry/threadEntry.service.js';
import { ROOM_TITLE, roomWords, shouldSayRoom } from './roomNotice.js';

// Tells the operator, unasked, that there is room for more work: see
// roomNotice.ts for when. It is looked at each time a node's load is read.
// The telling is a notice in the needs-you list (it belongs to no thread);
// said again on a later day, the notice still open is used, so these do not
// pile up.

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
      const last = await noticeService.findLatest('room');
      // The day is the day of whoever typed last: their start of day and zone.
      const typist = await threadEntryService.lastTypedBy();
      const settings = readOperatorSettings(await settingService.forUser(typist));
      const places = placesFree(capacity);
      const kept = backlogLine(backlog);
      if (
        !shouldSayRoom({
          places,
          kept,
          lastSaidAt: last ? (last.updatedAt ?? last.createdAt) : null,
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
      // Said again on a later day, the notice still open is brought up to date
      // rather than a second one added.
      const open = await noticeService.findOpenOf('room');
      if (open) await noticeService.update(open.id, { body: words }, actor);
      else
        await noticeService.create(
          {
            title: ROOM_TITLE,
            body: words,
            kind: 'room',
            status: 'open',
            thread_id: null,
            settledAt: null,
          },
          actor,
        );
      await threadService.announce(0);
      return 'said';
    } finally {
      looking = false;
    }
  },
};
