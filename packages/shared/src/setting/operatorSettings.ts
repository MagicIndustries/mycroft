import { z } from 'zod';
import { THREAD_GROUPING } from '../thread/headline.js';
import { THREAD_DEPTH } from '../thread/threadConsole.js';

// One person's settings for the console, kept in the settings store under the
// keys below (each person's own value wins over the app-wide one). They live
// on the server and not in the browser, so they are the same on every device
// that person opens the console from.

export const OPERATOR_SETTING_KEYS = {
  dayStartsAt: 'day.startsAt',
  timeZone: 'day.timeZone',
  density: 'board.density',
  showMycroftThreads: 'threads.showMycroft',
  threadDepth: 'threads.depth',
  threadGrouping: 'threads.grouping',
} as const;

export const BOARD_DENSITIES = ['comfortable', 'compact'] as const;
export type BoardDensity = (typeof BOARD_DENSITIES)[number];

/** Is this a time zone name the runtime knows, such as "Australia/Melbourne"? */
export function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** A time of day on the 24-hour clock, "06:30". */
export const TimeOfDaySchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use the 24-hour clock, like 06:30');

export const OperatorSettingsSchema = z.object({
  /** When this person's day begins: the moment "next day" notes come back. */
  dayStartsAt: TimeOfDaySchema,
  /** The zone that time of day is read in; null means the server's own. */
  timeZone: z.string().refine(isTimeZone, 'Not a time zone this system knows').nullable(),
  density: z.enum(BOARD_DENSITIES),
  /** Whether Mycroft's own threads are listed beside this person's, wherever threads are shown. */
  showMycroftThreads: z.boolean(),
  /** How far down threads are opened up wherever they are listed. */
  threadDepth: z.enum(THREAD_DEPTH),
  /** What the list of threads is grouped by: how pressing each is, what it is filed under, or where it runs. */
  threadGrouping: z.enum(THREAD_GROUPING),
});
export type OperatorSettings = z.infer<typeof OperatorSettingsSchema>;

// Midnight in the server's zone is what the console did before there were
// settings; it is the starting point, not a recommendation.
export const OPERATOR_SETTING_DEFAULTS: OperatorSettings = {
  dayStartsAt: '00:00',
  timeZone: null,
  density: 'comfortable',
  showMycroftThreads: false,
  threadDepth: 'threads',
  // By what it is filed under: the operator's choice of default (2026-12-19).
  threadGrouping: 'project',
};

/** A person's settings out of the settings store, with the default for anything unset or unreadable. */
export function readOperatorSettings(stored: Record<string, unknown>): OperatorSettings {
  const shape = OperatorSettingsSchema.shape;
  const pick = <K extends keyof OperatorSettings>(name: K): OperatorSettings[K] => {
    const parsed = shape[name].safeParse(stored[OPERATOR_SETTING_KEYS[name]]);
    return parsed.success ? (parsed.data as OperatorSettings[K]) : OPERATOR_SETTING_DEFAULTS[name];
  };
  return {
    dayStartsAt: pick('dayStartsAt'),
    timeZone: pick('timeZone'),
    density: pick('density'),
    showMycroftThreads: pick('showMycroftThreads'),
    threadDepth: pick('threadDepth'),
    threadGrouping: pick('threadGrouping'),
  };
}

const MINUTE = 60_000;
const DAY_MINUTES = 24 * 60;

/**
 * The most recent moment this person's day began.
 *
 * It steps back from now by the wall-clock time since the start of day, so on
 * the two days a year the clocks change it is out by the size of the change.
 */
export function dayStart(
  now: Date,
  settings: Pick<OperatorSettings, 'dayStartsAt' | 'timeZone'>,
): Date {
  const parts = new Intl.DateTimeFormat('en-GB', {
    ...(settings.timeZone ? { timeZone: settings.timeZone } : {}),
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const [startHour = 0, startMinute = 0] = settings.dayStartsAt.split(':').map(Number);
  const sinceStart =
    (part('hour') * 60 + part('minute') - (startHour * 60 + startMinute) + DAY_MINUTES) %
    DAY_MINUTES;
  return new Date(
    now.getTime() - sinceStart * MINUTE - part('second') * 1000 - now.getMilliseconds(),
  );
}
