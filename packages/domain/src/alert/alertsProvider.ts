import { execFile } from 'node:child_process';

// Telling the operator that something wants them, away from the console.
//
// The record of what happened is kept elsewhere (an access request, a work
// request, an approval); an alert only draws attention to it. Which channels
// are used is decided in #providers. Sending never throws: a channel that is
// down must not stop the work that raised the alert.

export const ALERT_KINDS = [
  'question',
  'access',
  'work',
  'permission',
  'change',
  'proposal',
  'deploy',
] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

export interface Alert {
  kind: AlertKind;
  /** A few words: who wants what. */
  title: string;
  body: string;
}

export interface AlertAdapter {
  readonly name: string;
  send(alert: Alert): Promise<void>;
}

/** Writes a line to the server's output. */
export function logAdapter(write: (line: string) => void = console.log): AlertAdapter {
  return {
    name: 'log',
    async send(alert) {
      write(`[alert:${alert.kind}] ${alert.title} — ${alert.body}`);
    },
  };
}

// PLACEHOLDER, not measured: how long a notification command may take before it is given up on.
const NOTIFY_TIMEOUT_MS = 5_000;
// macOS shows about this much of a notification's body; the rest is cut here, not mid-word by the system.
const BODY_SHOWN = 240;

/** A notification on the Mac that Mycroft itself runs on. Reaches nobody who is away from it. */
export function macosAdapter(): AlertAdapter {
  return {
    name: 'macos',
    send: (alert) =>
      new Promise<void>((resolve, reject) => {
        // The words are passed as arguments, never built into the script.
        execFile(
          'osascript',
          [
            '-e',
            'on run argv',
            '-e',
            'display notification (item 2 of argv) with title (item 1 of argv)',
            '-e',
            'end run',
            `Mycroft: ${alert.title}`,
            alert.body.slice(0, BODY_SHOWN),
          ],
          { timeout: NOTIFY_TIMEOUT_MS },
          (error) => (error ? reject(error) : resolve()),
        );
      }),
  };
}

/** Keeps what it was sent; for tests. */
export function memoryAdapter(): AlertAdapter & { sent: Alert[] } {
  const sent: Alert[] = [];
  return {
    name: 'memory',
    sent,
    async send(alert) {
      sent.push(alert);
    },
  };
}

const DRIVERS: Record<string, () => AlertAdapter> = {
  log: () => logAdapter(),
  macos: macosAdapter,
};

export interface Alerts {
  readonly names: string[];
  /** Send to every channel. Resolves when all have been tried; never rejects. */
  send(alert: Alert): Promise<void>;
}

/** Build the alert channels from their names (unknown names are an error at start, not at 3am). */
export function createAlerts(config: { channels: string[]; adapters?: AlertAdapter[] }): Alerts {
  const adapters = [
    ...config.channels.map((name) => {
      const make = DRIVERS[name];
      if (!make)
        throw new Error(
          `Unknown alert channel "${name}". Known: ${Object.keys(DRIVERS).join(', ')}.`,
        );
      return make();
    }),
    ...(config.adapters ?? []),
  ];
  return {
    names: adapters.map((adapter) => adapter.name),
    async send(alert) {
      await Promise.all(
        adapters.map((adapter) =>
          adapter.send(alert).catch((error: unknown) => {
            console.error(`alert channel "${adapter.name}" failed:`, error);
          }),
        ),
      );
    },
  };
}
