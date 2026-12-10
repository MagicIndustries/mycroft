import { describe, it, expect, afterEach } from 'vitest';
import { eq, inArray, sql } from 'drizzle-orm';
import { db } from '#db';
import { user } from '../user/user.table.js';
import { device } from './device.table.js';
import { deviceRepository } from './device.repository.js';

/**
 * Devices before people, against a real database — the check constraint is
 * the point, and a constraint can only be tested where it exists.
 *
 *   DATABASE_URL=postgres://<user>@localhost:5432/<db> \
 *     pnpm vitest run packages/domain/src/device/device.live.test.ts
 */
const live = Boolean(process.env['DATABASE_URL']);

const tag = `dev_${Date.now()}`;
const actor = { id: 1, can: () => true };
const madeUsers: number[] = [];

async function seedUser(label: string): Promise<number> {
  const [u] = await db
    .insert(user)
    .values({ email: `${tag}-${label}@test.local`, passwordHash: 'x', auditUser_id: 1 })
    .returning({ id: user.id });
  madeUsers.push(u!.id);
  return u!.id;
}

afterEach(async () => {
  if (!live) return;
  await db.delete(device).where(sql`${device.platform} = ${tag}`);
  if (madeUsers.length > 0) await db.delete(user).where(inArray(user.id, madeUsers));
  madeUsers.length = 0;
});

describe.runIf(live)('devices before people', () => {
  it('registers an install that belongs to nobody yet', async () => {
    const row = await deviceRepository.register(
      { anonymousId: `${tag}-a`, platform: tag, pushToken: 'tok-1' },
      actor,
    );
    expect(row.person_id).toBeNull();
    expect(row.anonymousId).toBe(`${tag}-a`);
  });

  it('re-registering the same install updates it rather than duplicating', async () => {
    // A second row means a second push for every notification, which is the
    // failure users actually report.
    await deviceRepository.register({ anonymousId: `${tag}-b`, platform: tag }, actor);
    await deviceRepository.register(
      { anonymousId: `${tag}-b`, platform: tag, pushToken: 'tok-2' },
      actor,
    );
    const rows = await db
      .select()
      .from(device)
      .where(eq(device.anonymousId, `${tag}-b`));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.pushToken).toBe('tok-2');
  });

  it('claiming sets the person and clears the anonymous id', async () => {
    const userId = await seedUser('claimer');
    await deviceRepository.register(
      { anonymousId: `${tag}-c`, platform: tag, pushToken: 'tok-3' },
      actor,
    );
    const claimed = await deviceRepository.claim(`${tag}-c`, userId, actor);
    expect(claimed?.person_id).toBe(userId);
    // Cleared, not kept: the anonymous id is exactly the thing that should
    // stop identifying anyone once a person is attached.
    expect(claimed?.anonymousId).toBeNull();
    expect(claimed?.pushToken).toBe('tok-3');
  });

  it('refuses to re-claim a device someone already owns', async () => {
    // An anonymous id is guessable in a way a session is not, so claiming
    // another person's install must not be possible by replaying one.
    const first = await seedUser('first');
    const second = await seedUser('second');
    await deviceRepository.register({ anonymousId: `${tag}-d`, platform: tag }, actor);
    await deviceRepository.claim(`${tag}-d`, first, actor);
    expect(await deviceRepository.claim(`${tag}-d`, second, actor)).toBeUndefined();
    expect(await deviceRepository.findForPerson(first)).toHaveLength(1);
    expect(await deviceRepository.findForPerson(second)).toHaveLength(0);
  });

  it('the database refuses a row owned by both, and by neither', async () => {
    const userId = await seedUser('both');
    await expect(
      db.insert(device).values({
        person_id: userId,
        anonymousId: `${tag}-e`,
        platform: tag,
        createdBy: 1,
        updatedBy: 1,
      }),
    ).rejects.toThrow();
    await expect(
      db.insert(device).values({ platform: tag, createdBy: 1, updatedBy: 1 }),
    ).rejects.toThrow();
  });

  it('a claimed device goes when its person does', async () => {
    const userId = await seedUser('departing');
    await deviceRepository.register({ anonymousId: `${tag}-f`, platform: tag }, actor);
    await deviceRepository.claim(`${tag}-f`, userId, actor);
    await db.delete(user).where(eq(user.id, userId));
    madeUsers.splice(madeUsers.indexOf(userId), 1);
    expect(await deviceRepository.findForPerson(userId)).toHaveLength(0);
  });
});
