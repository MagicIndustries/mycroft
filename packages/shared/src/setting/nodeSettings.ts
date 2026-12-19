// Settings for how Mycroft treats the machines it works on. They are app-wide
// (one value for everybody), kept in the settings store under the keys below.

export const NODE_SETTING_KEYS = {
  /** Hold a machine awake while sessions are working on it. */
  keepAwake: 'node.keepAwake',
} as const;

export interface NodeSettings {
  keepAwake: boolean;
}

// Off: a machine sleeps as its owner set it to until they say otherwise.
export const NODE_SETTING_DEFAULTS: NodeSettings = { keepAwake: false };

/** The node settings out of the settings store, with the default for anything unset or unreadable. */
export function readNodeSettings(stored: Record<string, unknown>): NodeSettings {
  const keepAwake = stored[NODE_SETTING_KEYS.keepAwake];
  return {
    keepAwake: typeof keepAwake === 'boolean' ? keepAwake : NODE_SETTING_DEFAULTS.keepAwake,
  };
}
