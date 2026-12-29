// Set, show or end the operator's standing permission (risk/standing.ts), as
// the System user. The terms are read from a file so they stay the operator's
// own words. The database comes from .env's HODOR_DB* vars (or DATABASE_URL).
//   pnpm exec tsx --env-file-if-exists=.env packages/domain/scripts/set-standing-permission.ts show
//   ... set-standing-permission.ts set <until, ISO> <terms file>
//   ... set-standing-permission.ts end
import { readFile } from 'node:fs/promises';
import { createSystemActor } from '@hodor/core';
import { authService } from '../src/auth/auth.service.js';
import { readStanding, STANDING_KEY } from '../src/risk/standing.js';
import { settingService } from '../src/setting/setting.service.js';

const [what, until, file] = process.argv.slice(2);
const actor = createSystemActor((await authService.seedSystem()).user_id);
if (what === 'set' && until && file && !Number.isNaN(Date.parse(until))) {
  await settingService.setApp(
    STANDING_KEY,
    { until, terms: (await readFile(file, 'utf8')).trim() },
    actor,
  );
} else if (what === 'end') {
  await settingService.setApp(STANDING_KEY, null, actor);
} else if (what !== 'show') {
  console.error('usage: set-standing-permission.ts show | set <until, ISO> <terms file> | end');
  process.exit(1);
}
const now = readStanding(await settingService.forUser(), new Date());
console.log(
  now ? `In force until ${now.until}:\n${now.terms}` : 'No standing permission in force.',
);
process.exit(0);
