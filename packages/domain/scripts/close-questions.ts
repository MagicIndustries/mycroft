// Close operator questions left open by mistake, through the repository, as
// the System user, with an outcome the console shows. For repairs only: the
// app closes questions itself (questions/follow.ts). The database comes from
// .env's HODOR_DB* vars (or DATABASE_URL).
//   pnpm exec tsx --env-file-if-exists=.env packages/domain/scripts/close-questions.ts \
//     answered|withdrawn "<outcome>" <id> [<id> ...]
// Only open questions are touched; each one's state before and after is printed.
import { createSystemActor } from '@hodor/core';
import { authService } from '../src/auth/auth.service.js';
import { operatorQuestionService } from '../src/operatorQuestion/operatorQuestion.service.js';
import { threadService } from '../src/thread/thread.service.js';

const [status, outcome, ...rest] = process.argv.slice(2);
const ids = rest.map(Number);
if (
  (status !== 'answered' && status !== 'withdrawn') ||
  !outcome ||
  ids.length === 0 ||
  ids.some((id) => !Number.isInteger(id))
) {
  console.error('usage: close-questions.ts answered|withdrawn "<outcome>" <id> [<id> ...]');
  process.exit(1);
}
const actor = createSystemActor((await authService.seedSystem()).user_id);
const threads = new Set<number>();
for (const id of ids) {
  const row = await operatorQuestionService.findById(id);
  if (!row) {
    console.log(`${id}: no such question`);
    continue;
  }
  if (row.status !== 'open') {
    console.log(`${id}: already ${row.status}, left alone`);
    continue;
  }
  await operatorQuestionService.update(
    id,
    {
      status,
      outcome,
      // No answer text: what he typed is in the thread, and a made-up answer
      // would be read later as one of his decisions (questions/settled.ts).
      ...(status === 'answered' ? { answeredAt: new Date() } : {}),
    },
    actor,
  );
  if (row.thread_id !== null) threads.add(row.thread_id);
  console.log(`${id}: open -> ${status} (${outcome})`);
}
for (const t of threads) await threadService.announce(t).catch(() => undefined);
process.exit(0);
