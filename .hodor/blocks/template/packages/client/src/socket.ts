import { tsrOptions, useAuth } from './auth.js';
import type { SocketEvents } from '@app/shared/socketEvents.gen.js';

// Live server→client push (websockets spec, docs/sockets.md): the server fans
// declared AppEvents out over GET <base>/socket (a delivery edge of the event
// bus — servers emit domain events, never talk to sockets). This is the
// receiving half. Lazy: no connection until the first on()/subscribe().
// Reconnects with capped backoff, resubscribes channels, and picks up the
// current bearer token on every (re)connect.

type Handler<Payload = unknown> = (payload: Payload) => void;

export interface AppSocket {
  /**
   * Receive a pushed event by name; returns unsubscribe. Typed against the
   * app's SocketEvents wire contract (packages/shared/src/socketEvents.gen.ts,
   * built by `hodor sync` from each module's `<name>.socket.ts`) when `name`
   * is one of its keys — no explicit type argument needed. Anything else
   * (an event pushed with no wire map) falls back to `unknown`.
   */
  on<Name extends string, Payload = Name extends keyof SocketEvents ? SocketEvents[Name] : unknown>(
    name: Name,
    handler: Handler<Payload>,
  ): () => void;
  /** Join / leave a scoped channel ('user:7', 'post:42'). */
  subscribe(channel: string): void;
  unsubscribe(channel: string): void;
  close(): void;
}

export function createSocket(base: string = tsrOptions.baseUrl): AppSocket {
  const handlers = new Map<string, Set<Handler>>();
  const channels = new Set<string>();
  let ws: WebSocket | null = null;
  let attempts = 0;
  let closed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const url = () => {
    const token = useAuth.getState().token;
    const origin = window.location.origin.replace(/^http/, 'ws');
    return `${origin}${base}/socket${token ? `?token=${encodeURIComponent(token)}` : ''}`;
  };

  const connect = () => {
    timer = undefined;
    if (closed) return;
    ws = new WebSocket(url());
    ws.onopen = () => {
      attempts = 0;
      for (const channel of channels) {
        ws?.send(JSON.stringify({ type: 'subscribe', channel }));
      }
    };
    ws.onmessage = (message) => {
      let frame: { type?: string; name?: string; payload?: unknown };
      try {
        frame = JSON.parse(String(message.data)) as typeof frame;
      } catch {
        return;
      }
      if (frame.type !== 'event' || typeof frame.name !== 'string') return;
      for (const handler of handlers.get(frame.name) ?? []) handler(frame.payload);
    };
    ws.onclose = () => {
      ws = null;
      if (closed) return;
      attempts += 1;
      timer = setTimeout(connect, Math.min(30_000, 1000 * 2 ** Math.min(attempts, 5)));
    };
    ws.onerror = () => ws?.close();
  };

  const ensure = () => {
    if (!ws && timer === undefined && !closed) connect();
  };

  return {
    on(name, handler) {
      let set = handlers.get(name);
      if (!set) {
        set = new Set();
        handlers.set(name, set);
      }
      set.add(handler as Handler);
      ensure();
      return () => set.delete(handler as Handler);
    },
    subscribe(channel) {
      channels.add(channel);
      ensure();
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'subscribe', channel }));
      }
    },
    unsubscribe(channel) {
      channels.delete(channel);
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'unsubscribe', channel }));
      }
    },
    close() {
      closed = true;
      if (timer !== undefined) clearTimeout(timer);
      ws?.close();
      ws = null;
    },
  };
}

let shared: AppSocket | null = null;

/** The app's shared socket — lazy; nothing connects until first use. */
export function socket(): AppSocket {
  shared ??= createSocket();
  return shared;
}
