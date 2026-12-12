import { describe, expect, it } from 'vitest';
import { describeConnection } from './describe.js';

const cio = {
  name: 'customerio',
  service: 'customer.io',
  kind: 'cli',
  command: 'cio',
  envVar: 'CIO_TOKEN',
  notes: 'US region.',
};
const secret = (over: object) => ({
  secret: 's',
  service: 'customer.io',
  level: 'read',
  environment: 'any',
  granted: false,
  ...over,
});

describe('describeConnection', () => {
  it('lists the credentials for its service only, lowest level first', () => {
    const text = describeConnection(cio, [
      secret({ secret: 'cio-admin', level: 'admin' }),
      secret({ secret: 'sentry-read', service: 'sentry' }),
      secret({ secret: 'cio-read', granted: true }),
    ]);
    expect(text.indexOf('cio-read')).toBeLessThan(text.indexOf('cio-admin'));
    expect(text).toContain('cio-read (read, any), granted to you');
    expect(text).toContain('cio-admin (admin, any), not granted: ask with request_access');
    expect(text).not.toContain('sentry-read');
    expect(text).toContain('env "CIO_TOKEN", and a command starting with cio');
    expect(text).toContain('US region.');
  });

  it('says so when there is no credential the project may use', () => {
    const text = describeConnection(cio, []);
    expect(text).toContain('holds no credential');
    expect(text).not.toContain('run_with_secret');
  });
});
