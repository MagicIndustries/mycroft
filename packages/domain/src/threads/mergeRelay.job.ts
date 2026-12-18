import { defineJob } from '@hodor/core';
import { mergeRelayService } from './mergeRelay.service.js';

// PLACEHOLDER, not measured: how often thread branches are checked against
// their repos' remotes when nothing else prompts a look (a session finishing a
// turn does). It bounds how long a merge made outside Mycroft, such as a pull
// request merged on GitHub, goes unnoticed. Replace it once the operator says
// how soon that news is wanted, or with a webhook from the remote.
const EVERY_MS = 5 * 60_000;

export const mergeRelayJob = defineJob<Record<string, never>>({
  name: 'sync.merge-relay',
  attempts: 1,
  schedule: { every: EVERY_MS, payload: {} },
  async handler(_payload, ctx) {
    const result = await mergeRelayService.check();
    ctx.run.note(`${result.landed} branch(es) landed; ${result.told} piece(s) of news carried`);
  },
});
