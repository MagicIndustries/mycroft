import { useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { NODE_SETTING_KEYS, readNodeSettings } from '@app/shared/setting/nodeSettings.js';
import { SchemaForm } from '../../ui/SchemaForm.js';
import { serverMessage, useNotification } from '../../ui/Toasts.js';
import { settingApi } from './setting.api.js';
import { SETTINGS_KEY } from './useOperatorSettings.js';

// How Mycroft treats the machine it runs on. One value for everybody, unlike
// the settings above, so changing it needs the right to change app settings.

const schema = z.object({ keepAwake: z.boolean() });
type Draft = z.infer<typeof schema>;

const HELP = {
  keepAwake:
    'While any session is working on the machine Mycroft runs on, and for two minutes after the last one stops, the machine is kept from going to sleep. Off, it sleeps as you have set it to, and work stops while it does. A closed lid still sleeps it.',
};

export function NodeSettings() {
  const client = useQueryClient();
  const { addNotification } = useNotification();
  const stored = settingApi.list.useQuery({ queryKey: [...SETTINGS_KEY] });
  const write = settingApi.setApp.useMutation();
  if (stored.data?.status !== 200) return null;
  const settings = readNodeSettings(stored.data.body.settings);

  return (
    <section className="max-w-xl space-y-6">
      <header>
        <h2 className="text-xl font-semibold tracking-tight">Mycroft's machine</h2>
        <p className="text-sm text-muted-foreground">
          These are the same for everybody who uses this Mycroft.
        </p>
      </header>
      <SchemaForm<Draft>
        schema={schema}
        submitLabel="Save"
        submitting={write.isPending}
        toast={false}
        help={HELP}
        defaultValues={{ keepAwake: settings.keepAwake }}
        onSubmit={(draft) => {
          write
            .mutateAsync({
              params: { key: NODE_SETTING_KEYS.keepAwake },
              body: { value: draft.keepAwake },
            })
            .then(
              async () => {
                await client.invalidateQueries({ queryKey: [...SETTINGS_KEY] });
                addNotification({ message: 'Saved', type: 'success' });
              },
              (error: unknown) =>
                addNotification({
                  message: serverMessage(error, "Couldn't save that setting"),
                  type: 'error',
                }),
            );
        }}
      />
    </section>
  );
}
