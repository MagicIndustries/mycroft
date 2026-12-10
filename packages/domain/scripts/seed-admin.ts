// First-admin bootstrap. Tables must exist. The database comes from the discrete HODOR_DB* vars in
// .env (or DATABASE_URL, which overrides them) — see packages/domain/src/dbUrl.ts.
//   pnpm exec tsx --env-file-if-exists=.env packages/domain/scripts/seed-admin.ts <email>
// The password is prompted for, piped in, or read from ADMIN_PASSWORD, never
// passed as an argument (see readPassword.ts).
import { authService } from '../src/auth/auth.service.js';
import { readPassword } from './readPassword.js';

const [email, argvPassword] = process.argv.slice(2);
if (!email) {
  console.error('usage: seed-admin.ts <email>   (the password is prompted for, or piped in)');
  process.exit(1);
}
const result = await authService.seedAdmin(email, await readPassword(argvPassword));
console.log(
  result.created
    ? `seeded admin ${email} (user ${result.user_id}, role 'Superuser', permission '*')`
    : `admin already exists: ${email} is user ${result.user_id} — nothing changed`,
);
process.exit(0);
