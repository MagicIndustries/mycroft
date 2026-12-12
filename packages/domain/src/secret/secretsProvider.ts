import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

// The secrets provider seam. Mycroft keeps the record of a secret itself (its
// name, scope, level, grants and every use); an adapter is asked only to hold
// a value and give it back by a reference. Which adapter runs is decided in
// providers.ts, never at the call site, and each secret records the adapter
// that holds it, so an instance can use more than one at once.

/** What an adapter can do beyond holding a value. */
export interface SecretsFeatures {
  /** It keeps earlier values when one is replaced. */
  versions: boolean;
  /** It can issue values that expire on their own. */
  shortLived: boolean;
}

export interface SecretsAdapter {
  readonly features: SecretsFeatures;
  /** Hold a value; the reference returned is all that is needed to get it back. */
  put(value: string, hint: { name: string }): Promise<string>;
  get(ref: string): Promise<string>;
  /** Replace the value; the reference may change. */
  replace(ref: string, value: string, hint: { name: string }): Promise<string>;
  remove(ref: string): Promise<void>;
}

export interface SecretsProvider {
  readonly default: string;
  readonly names: string[];
  /** The named adapter, or the default one. Throws for a name that is not configured. */
  adapter(name?: string | null): { name: string } & SecretsAdapter;
}

export type SecretsAdapterConfig =
  | { driver: 'builtin'; key: () => Buffer }
  | { driver: 'memory' }
  | { driver: 'custom'; adapter: SecretsAdapter };

const NO_EXTRAS: SecretsFeatures = { versions: false, shortLived: false };

// The built-in adapter holds nothing of its own: the reference it returns IS
// the value, sealed with AES-256-GCM under the instance's key, and Mycroft
// stores that reference in its own database like any other. A copy of the
// database is therefore useless without the key, which is kept outside it.
const SEAL = 'v1';

export function builtinAdapter(key: () => Buffer): SecretsAdapter {
  const seal = (value: string) => {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key(), iv);
    const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    return [SEAL, iv, cipher.getAuthTag(), body]
      .map((part) => (typeof part === 'string' ? part : part.toString('base64')))
      .join(':');
  };
  return {
    features: NO_EXTRAS,
    put: async (value) => seal(value),
    replace: async (_ref, value) => seal(value),
    remove: async () => {},
    async get(ref) {
      const [version, iv, tag, body] = ref.split(':');
      if (version !== SEAL || !iv || !tag || body === undefined) {
        throw new Error('This secret is not in a form the built-in store can read.');
      }
      const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
      decipher.setAuthTag(Buffer.from(tag, 'base64'));
      try {
        return Buffer.concat([
          decipher.update(Buffer.from(body, 'base64')),
          decipher.final(),
        ]).toString('utf8');
      } catch {
        throw new Error('This secret cannot be opened with the key this instance holds.');
      }
    },
  };
}

/** Holds values in this process only. For tests. */
export function memoryAdapter(): SecretsAdapter {
  const held = new Map<string, string>();
  let next = 0;
  const put = async (value: string) => {
    const ref = `mem:${++next}`;
    held.set(ref, value);
    return ref;
  };
  return {
    features: NO_EXTRAS,
    put,
    async get(ref) {
      const value = held.get(ref);
      if (value === undefined) throw new Error('No such secret is held.');
      return value;
    },
    async replace(ref, value) {
      held.delete(ref);
      return put(value);
    },
    remove: async (ref) => void held.delete(ref),
  };
}

/**
 * The instance's key for the built-in adapter: 32 bytes, base64. Taken from
 * the environment when given; otherwise read from a file that only this user
 * can read, which is made on first use. The key is never kept in the database.
 */
export function instanceKey(options: { fromEnv?: string | undefined; file: string }): () => Buffer {
  let key: Buffer | null = null;
  return () => {
    if (key) return key;
    let encoded = options.fromEnv;
    if (!encoded) {
      if (!existsSync(options.file)) {
        mkdirSync(dirname(options.file), { recursive: true, mode: 0o700 });
        writeFileSync(options.file, `${randomBytes(32).toString('base64')}\n`, { mode: 0o600 });
        chmodSync(options.file, 0o600);
      }
      encoded = readFileSync(options.file, 'utf8').trim();
    }
    const decoded = Buffer.from(encoded, 'base64');
    if (decoded.length !== 32) {
      throw new Error('The secrets key must be 32 bytes, base64 encoded.');
    }
    key = decoded;
    return key;
  };
}

export function createSecrets(config: {
  default: string;
  adapters: Record<string, SecretsAdapterConfig>;
}): SecretsProvider {
  const built = new Map<string, SecretsAdapter>();
  const make = (name: string): SecretsAdapter => {
    const spec = config.adapters[name];
    if (!spec) throw new Error(`No secrets adapter named "${name}" is set up on this instance.`);
    if (spec.driver === 'builtin') return builtinAdapter(spec.key);
    if (spec.driver === 'memory') return memoryAdapter();
    return spec.adapter;
  };
  if (!config.adapters[config.default]) make(config.default);
  return {
    default: config.default,
    names: Object.keys(config.adapters),
    adapter(name) {
      const chosen = name ?? config.default;
      let adapter = built.get(chosen);
      if (!adapter) {
        adapter = make(chosen);
        built.set(chosen, adapter);
      }
      const { features, put, get, replace, remove } = adapter;
      return { name: chosen, features, put, get, replace, remove };
    },
  };
}
