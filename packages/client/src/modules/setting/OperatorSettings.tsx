import { useMemo } from 'react';
import { z } from 'zod';
import {
  BOARD_DENSITIES,
  TimeOfDaySchema,
  type BoardDensity,
} from '@app/shared/setting/operatorSettings.js';
import { SchemaForm } from '../../ui/SchemaForm.js';
import { serverMessage, useNotification } from '../../ui/Toasts.js';
import { useOperatorSettings } from './useOperatorSettings.js';

// Your own settings for the console. They belong to the person signed in, not
// to the browser, so they follow you from one device to the next.

interface Draft {
  dayStartsAt: string;
  timeZone: string;
  density: BoardDensity;
}

const HELP = {
  dayStartsAt:
    'When your day begins, on the 24-hour clock (06:30). A note parked for the "next day" comes back at this time.',
  timeZone: 'The zone that time is read in.',
  density: 'How much each card on the sessions board shows.',
};

/** Every zone the browser knows, with the one this device is in and UTC always present. */
function zones(here: string): [string, ...string[]] {
  const known =
    typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  return [...new Set([here, 'UTC', ...known])].sort() as [string, ...string[]];
}

export function OperatorSettings() {
  const { addNotification } = useNotification();
  const { settings, loaded, saving, save } = useOperatorSettings();
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const schema = useMemo(
    () =>
      z.object({
        dayStartsAt: TimeOfDaySchema,
        timeZone: z.enum(zones(settings.timeZone ?? here)),
        density: z.enum(BOARD_DENSITIES),
      }),
    [settings.timeZone, here],
  );

  if (!loaded) return <p>Loading…</p>;

  return (
    <section className="max-w-xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Your settings</h1>
        <p className="text-sm text-muted-foreground">
          These are yours and follow you to any device you sign in on.
          {settings.timeZone === null
            ? ` No time zone is saved yet, so the server's own is in use; this device is in ${here}.`
            : ''}
        </p>
      </header>
      <SchemaForm<Draft>
        schema={schema}
        submitLabel="Save settings"
        submitting={saving}
        toast={false}
        help={HELP}
        defaultValues={{
          dayStartsAt: settings.dayStartsAt,
          timeZone: settings.timeZone ?? here,
          density: settings.density,
        }}
        onSubmit={(draft) => {
          save(draft).then(
            () => addNotification({ message: 'Settings saved', type: 'success' }),
            (error: unknown) =>
              addNotification({
                message: serverMessage(error, "Couldn't save your settings"),
                type: 'error',
              }),
          );
        }}
      />
    </section>
  );
}
