// Auth housekeeping: expired sessions + spent reset tokens. Run on a cron:
//   pnpm exec tsx --env-file-if-exists=.env packages/domain/scripts/sweep-auth.ts
import { sessionRepository } from '../src/auth/session.repository.js';
import { passwordResetRepository } from '../src/auth/password-reset.repository.js';
import { authCodeRepository } from '../src/auth/auth-code.repository.js';

const now = new Date();
const sessions = await sessionRepository.removeExpired(now);
const resets = await passwordResetRepository.removeSpent(now);
const codes = await authCodeRepository.removeSpent(now);
console.log(
  `swept ${sessions} expired session(s), ${resets} spent reset token(s), ${codes} spent SSO code(s)`,
);
process.exit(0);
