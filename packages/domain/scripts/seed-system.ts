// System-user bootstrap (Hodor data rules): seeds the locked 'system' account
// whose id consumers, seeds and schedulers pass to createSystemActor(id).
// Tables must exist. The database comes from the discrete HODOR_DB* vars in
// .env (or DATABASE_URL, which overrides them) — see packages/domain/src/dbUrl.ts.
//   pnpm exec tsx --env-file-if-exists=.env packages/domain/scripts/seed-system.ts [email]
import { authService } from '../src/auth/auth.service.js';

const [email] = process.argv.slice(2);
const result = await authService.seedSystem(email);
console.log(
  result.created
    ? `seeded System user (user ${result.user_id}, role 'system', locked) — ` +
        `pass ${result.user_id} to createSystemActor() for non-request writes`
    : `System user already exists (user ${result.user_id}) — nothing changed`,
);
process.exit(0);
