import type { CapabilityGroup } from '@hodor/core/capabilities';
import { describe, expect, it } from 'vitest';
import { unionReserved } from './capabilityReserved.js';

/** A real group, so the test exercises the type the router actually passes. */
const group = (reserved?: readonly string[]): CapabilityGroup => ({
  id: 'setting',
  title: 'Settings',
  actions: { admin: 'Administer settings' },
  ...(reserved ? { reserved } : {}),
});

describe('unionReserved', () => {
  it('takes reserved keys declared on the action', () => {
    expect(unionReserved([group(['setting:admin'])], [])).toEqual(['setting:admin']);
  });

  it('still honours the app-level list, so an unmigrated app keeps working', () => {
    expect(unionReserved([group([])], ['audit:purge'])).toEqual(['audit:purge']);
  });

  it('lists a key named in both exactly once', () => {
    expect(unionReserved([group(['audit:purge'])], ['audit:purge'])).toEqual(['audit:purge']);
  });

  it('tolerates a group from an older core, which carries no reserved at all', () => {
    expect(unionReserved([group(), group(['x:y'])], [])).toEqual(['x:y']);
  });

  it('is empty when nothing anywhere is reserved', () => {
    expect(unionReserved([group([])], [])).toEqual([]);
  });
});
