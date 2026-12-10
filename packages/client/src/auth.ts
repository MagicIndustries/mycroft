import { tsRestFetchApi, type ApiFetcherArgs } from '@ts-rest/core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface AuthState {
  token: string | null;
  setToken(token: string | null): void;
}

/** Bearer token store, persisted so a refresh keeps the session. */
export const useAuth = create<AuthState>()(
  persist((set) => ({ token: null, setToken: (token) => set({ token }) }), {
    name: 'hodor-auth',
  }),
);

/**
 * Client options for initTsrReactQuery(contract, tsrOptions). The base is
 * '/control' — this SPA talks to the control surface (defineApi prefix), and
 * the dev proxy forwards the surface prefixes to the API server; contract
 * paths ('/auth/login', …) are relative to it. Bearer header per request.
 */
export const tsrOptions = {
  baseUrl: '/control',
  baseHeaders: {
    authorization: () => {
      const token = useAuth.getState().token;
      return token ? `Bearer ${token}` : '';
    },
  },
  // A 401 means the session is gone (expired, revoked, or a stale token
  // from another database) — never render guarded screens against it:
  // drop the token and return to the login form.
  api: async (args: ApiFetcherArgs) => {
    const response = await tsRestFetchApi(args);
    if (response.status === 401 && useAuth.getState().token !== null) {
      useAuth.getState().setToken(null);
      if (!window.location.pathname.startsWith('/login')) {
        window.location.assign('/login');
      }
    }
    return response;
  },
};
