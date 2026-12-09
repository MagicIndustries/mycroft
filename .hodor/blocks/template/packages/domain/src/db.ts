import { createDatabase } from '@hodor/core/db/postgres';
import { resolveDatabaseUrl } from './dbUrl.js';

// The package's Drizzle client. The Database provider (ADR-0001) owns
// connection, pooling, and session setup — including pinning the connection to
// UTC — and hands back a Drizzle client repositories import directly. The
// adapter import (@hodor/core/db/<driver>) is the project's single dialect;
// switching vendors is a config change + regen, not a runtime toggle.
// The connection string is assembled in dbUrl.ts from the discrete
// HODOR_DB* variables, with DATABASE_URL as an override — see that file for
// why pieces beat one string.
export const { db } = createDatabase({ url: resolveDatabaseUrl() });
