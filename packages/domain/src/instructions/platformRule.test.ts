import { describe, expect, it } from 'vitest';
import { corePrompt } from '../core/context.js';
import { CORE_SYSTEM } from '../core/model.js';
import { orderPrompt } from '../core/order.js';
import { INTAKE_SYSTEM } from '../threads/intake.js';
import { instructionsService } from './instructions.service.js';
import { PLATFORM_RULE } from './platformRule.js';

// A new thread about something else entirely: nothing on record, and neither
// its line nor its work says a word about platforms.
const record = {
  title: 'Notes folder',
  brief: null,
  amendments: [],
  items: [],
  questions: [],
  turns: [],
};
const line = 'make me a folder of notes';
const order = {
  title: 'Notes folder',
  ask: 'Make a folder called notes.',
  brief: null,
  amendments: [],
};

describe("the operator's standing rule on which platform is worked on", () => {
  it('names both platforms, and leaves room for supporting repos not named', () => {
    for (const name of ['emagineer-core', 'emagineerRN', 'embricks', 'infrastructure'])
      expect(PLATFORM_RULE).toContain(name);
    for (const name of [
      'every Heroku environment',
      'emagineer-webservices',
      'emagineer-unity-client',
    ])
      expect(PLATFORM_RULE).toContain(name);
    expect(PLATFORM_RULE).toContain('examples, not the whole list');
    expect(PLATFORM_RULE).toContain('they mean the new platform, never anything on Heroku');
    expect(PLATFORM_RULE).toContain('ask the operator; do not guess');
  });

  it('is in front of the core when it reads the first line of an unrelated thread', () => {
    expect(corePrompt(record, line)).not.toContain('Heroku');
    expect(CORE_SYSTEM).toContain(PLATFORM_RULE);
  });

  it('is in front of what lays a typed list out as a plan', () => {
    expect(INTAKE_SYSTEM).toContain(PLATFORM_RULE);
  });

  it('is given to the worker of an unrelated piece, with or without a standing permission', () => {
    expect(orderPrompt(order, 'You are in /tmp/t9.')).toContain(PLATFORM_RULE);
    const standing = { until: '2027-01-04T12:59:59.000Z', terms: 'Allowed: deploying.' };
    expect(orderPrompt(order, 'You are in /tmp/t9.', standing)).toContain(PLATFORM_RULE);
  });

  it('is in the rules file a session with no project is started with', async () => {
    expect(await instructionsService.forFolder(null, '/tmp/t9')).toBe(PLATFORM_RULE);
  });
});
