import type { Settings } from '../config/settings';
import type { SettingsRepo } from './settingsRepo';

/** Keeps settings for this visit only, when the database cannot be used. */
export function createMemorySettingsRepo(): SettingsRepo {
  let current: Settings | null = null;
  return {
    load: () => Promise.resolve({ settings: current, invalid: false }),
    save: (settings) => {
      current = settings;
      return Promise.resolve();
    },
  };
}
