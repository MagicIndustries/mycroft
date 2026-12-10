import { useQueryClient } from '@tanstack/react-query';
import {
  OPERATOR_SETTING_KEYS,
  readOperatorSettings,
  type OperatorSettings,
} from '@app/shared/setting/operatorSettings.js';
import { settingApi } from './setting.api.js';

// The signed-in person's console settings, and a way to change them. They are
// kept on the server, so a change made on one device is there on the next.

export const SETTINGS_KEY = ['settings'] as const;

export function useOperatorSettings() {
  const client = useQueryClient();
  const stored = settingApi.list.useQuery({ queryKey: [...SETTINGS_KEY] });
  const write = settingApi.setMine.useMutation();
  const settings = readOperatorSettings(
    stored.data?.status === 200 ? stored.data.body.settings : {},
  );

  /** Save some of the settings; resolves once all of them are stored. */
  const save = async (changes: Partial<OperatorSettings>) => {
    const names = Object.keys(changes) as (keyof OperatorSettings)[];
    await Promise.all(
      names.map((name) =>
        write.mutateAsync({
          params: { key: OPERATOR_SETTING_KEYS[name] },
          body: { value: changes[name] },
        }),
      ),
    );
    // The board's queue depends on the start of day, so it is asked for again too.
    await client.invalidateQueries({ queryKey: [...SETTINGS_KEY] });
    await client.invalidateQueries({ queryKey: ['console'] });
  };

  return { settings, loaded: stored.data?.status === 200, saving: write.isPending, save };
}
