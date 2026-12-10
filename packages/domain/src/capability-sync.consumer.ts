import { defineConsumer } from '@hodor/core';
import { capabilityGroups } from '@app/shared/capabilities.gen.js';
import { capabilityGrants } from '@app/shared/capabilityGrants.js';
import { authService } from './auth/auth.service.js';
import { roleService } from './role/role.service.js';

// Boot-time capability upsert (spec: .scratch/capabilities): every declared
// key lands in the permission table so the role admin can grant it by id.
// Idempotent — safe in every process; afterListen so serving never waits.
// The system user stamps the rows (seedSystem is idempotent too).
//
// Then the app's declared grants are applied, each (role, capability) pair
// exactly once ever — see packages/shared/src/capabilityGrants.ts for what
// that buys and why "once" is tracked rather than inferred. Upserting keys
// alone leaves them held by nobody, which is how a newly generated model
// ends up 403 for every role but a '*' holder.

export const capabilitySync = defineConsumer({
  name: 'capability-sync',
  describe:
    'Upserts every declared capability key at boot so the role admin can grant it, then applies the app’s declared grants once each.',
  phase: 'afterListen',
  start: async ({ log }) => {
    const { user_id } = await authService.seedSystem();
    const system = { id: user_id, can: () => true, isSystem: true };
    await roleService.syncDeclaredCapabilities(capabilityGroups, system);

    const { granted, rolesCreated } = await roleService.applyDeclaredGrants(
      capabilityGrants,
      system,
    );
    // At info, and only when something happened: a once-per-pair event is
    // rare and consequential, and silence on the other boots is the point.
    if (rolesCreated.length > 0) {
      log.info({ roles: rolesCreated }, 'created role(s) declared in capabilityGrants');
    }
    if (granted.length > 0) {
      log.info({ grants: granted }, 'applied declared capability grant(s)');
    }
  },
});
