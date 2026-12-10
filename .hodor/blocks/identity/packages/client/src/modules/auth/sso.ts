import { tsrOptions, useAuth } from '../../auth.js';

// Cross-surface SSO handoff, client kit (sso-handoff spec). Identity moves
// between same-app SPAs as a one-time code in the URL fragment — fragments
// never reach a server, so no log ever sees a code. Codes are single-use
// with a 60s TTL; each surface's door still gates the arrival.

const base = tsrOptions.baseUrl;

/**
 * Arrival half: redeem a `#sso=<code>` fragment for this surface's own
 * session BEFORE the app renders (await it in main.tsx), so guarded screens
 * never flash the login form. The fragment is stripped from the address bar
 * and history before any network call; any failure falls through silently —
 * the app boots logged-out and the login screen takes over.
 */
export async function redeemSsoFragment(): Promise<void> {
  const match = /[#&]sso=([A-Za-z0-9._~-]+)/.exec(window.location.hash);
  if (!match) return;
  history.replaceState(null, '', window.location.pathname + window.location.search);
  try {
    const response = await fetch(`${base}/auth/sso/redeem`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: match[1] }),
    });
    if (!response.ok) return;
    const { token } = (await response.json()) as { token: string };
    useAuth.getState().setToken(token);
  } catch {
    // network failure — boot logged-out; the login screen takes over
  }
}

/**
 * Departure half: mint a handoff code and navigate to another surface with
 * it in the fragment. `target` is a surface name resolved through the
 * server's surface registry (config.surfaces, core ≥ 0.7.0) — or an
 * absolute origin URL to bypass the registry. Falls back to a plain
 * navigation when minting fails (the target's login screen takes over),
 * and does nothing when the target surface is unknown.
 */
export async function ssoNavigate(target: string): Promise<void> {
  const origin = /^https?:\/\//.test(target) ? target : await surfaceOrigin(target);
  if (!origin) return;
  try {
    const token = useAuth.getState().token;
    const response = await fetch(`${base}/auth/sso/code`, {
      method: 'POST',
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
    if (response.ok) {
      const { code } = (await response.json()) as { code: string };
      window.location.assign(`${origin}/#sso=${code}`);
      return;
    }
  } catch {
    // fall through to the plain navigation below
  }
  window.location.assign(origin);
}

async function surfaceOrigin(name: string): Promise<string | undefined> {
  try {
    const response = await fetch(`${base}/surfaces`);
    if (!response.ok) return undefined;
    const { surfaces } = (await response.json()) as { surfaces: Record<string, string> };
    return surfaces[name];
  } catch {
    return undefined;
  }
}
