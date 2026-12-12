import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { builtinAdapter, createSecrets } from './secretsProvider.js';

const key = randomBytes(32);

describe('the built-in secrets adapter', () => {
  it('gives back the value it was given, from a reference that does not contain it', async () => {
    const adapter = builtinAdapter(() => key);
    const ref = await adapter.put('sk-live-abc123', { name: 'a' });
    expect(ref).not.toContain('sk-live-abc123');
    expect(await adapter.get(ref)).toBe('sk-live-abc123');
  });

  it('seals the same value differently each time', async () => {
    const adapter = builtinAdapter(() => key);
    expect(await adapter.put('same', { name: 'a' })).not.toBe(
      await adapter.put('same', { name: 'a' }),
    );
  });

  it('refuses a reference sealed under another key', async () => {
    const ref = await builtinAdapter(() => key).put('value', { name: 'a' });
    await expect(builtinAdapter(() => randomBytes(32)).get(ref)).rejects.toThrow(/key/);
  });

  it('refuses a reference that was altered', async () => {
    const adapter = builtinAdapter(() => key);
    const ref = await adapter.put('value', { name: 'a' });
    const parts = ref.split(':');
    parts[3] = Buffer.from('other').toString('base64');
    await expect(adapter.get(parts.join(':'))).rejects.toThrow();
  });
});

describe('the secrets provider', () => {
  const provider = createSecrets({
    default: 'one',
    adapters: { one: { driver: 'memory' }, two: { driver: 'memory' } },
  });

  it('uses the default adapter when none is named', () => {
    expect(provider.adapter().name).toBe('one');
    expect(provider.adapter(null).name).toBe('one');
    expect(provider.adapter('two').name).toBe('two');
  });

  it('keeps each adapter apart', async () => {
    const ref = await provider.adapter('one').put('value', { name: 'a' });
    expect(await provider.adapter('one').get(ref)).toBe('value');
    await expect(provider.adapter('two').get(ref)).rejects.toThrow();
  });

  it('refuses an adapter that is not set up', () => {
    expect(() => provider.adapter('vault')).toThrow(/not set up|No secrets adapter/);
  });
});
