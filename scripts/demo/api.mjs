// The demo instance's control API, signed in with the demo login that
// instance.sh made. Used by setup and by the runner for what happens off camera.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const DEMO_HOME = join(homedir(), '.mycroft-demo');
export const API = process.env.DEMO_API || 'http://localhost:4597/control';
export const CONSOLE = process.env.DEMO_CONSOLE || 'http://localhost:5194';

export function login() {
  const text = readFileSync(join(DEMO_HOME, 'demo-login'), 'utf8');
  const get = (k) => new RegExp(`^${k}=(.*)$`, 'm').exec(text)?.[1];
  return { email: get('email'), password: get('password') };
}

let token = null;
export async function call(method, path, body) {
  if (!token) {
    const r = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(login()),
    });
    if (!r.ok) throw new Error(`login failed: ${r.status} ${await r.text()}`);
    token = (await r.json()).token;
  }
  const r = await fetch(`${API}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

export const say = (text, thread_id = null) => call('POST', '/console/say', { text, thread_id });
export const overview = () => call('GET', '/console/threads');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Wait until `test` returns something truthy, reading the overview each time. */
export async function until(test, { every = 1500, within = 120_000, what = 'a condition' } = {}) {
  const end = Date.now() + within;
  while (Date.now() < end) {
    const got = test(await overview());
    if (got) return got;
    await sleep(every);
  }
  throw new Error(`timed out waiting for ${what}`);
}
