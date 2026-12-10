// Reset an existing user's password (dev / admin recovery). Unlike seed-admin
// (idempotent — no-op if the email exists), this rotates the stored hash.
// Tables must exist. The database comes from the discrete HODOR_DB* vars in
// .env (or DATABASE_URL, which overrides them) — see packages/domain/src/dbUrl.ts.
//   hodor auth reset-password <email>
// or directly (prompts for the password; see readPassword.ts for the rest):
//   pnpm exec tsx --env-file-if-exists=.env packages/domain/scripts/reset-admin-password.ts <email>
import { userRepository } from '../src/user/user.repository.js';
import { userService } from '../src/user/user.service.js';
import { readPassword } from './readPassword.js';

const [email, argvPassword] = process.argv.slice(2);
if (!email) {
  console.error(
    'usage: reset-admin-password.ts <email>   (the password is prompted for, or piped in)',
  );
  process.exit(1);
}
// Look the user up first, so a typo in the email fails before anyone types a password.
const user = await userRepository.findOne({ email });
if (!user) {
  console.error(`no user with email ${email}`);
  process.exit(1);
}
const password = await readPassword(argvPassword);
await userService.setPassword(user.id, password, { id: user.id, can: () => true });
console.log(`reset password for ${email} (user ${user.id})`);
process.exit(0);
