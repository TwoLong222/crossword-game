import * as v from 'valibot';
import { THEMES, type Settings } from '../config/settings';
import { withTimeout } from './errors';
import type { GameDb } from './migrations';

export interface LoadedSettings {
  /** What was saved, or null if there is nothing usable. */
  settings: Settings | null;
  /** Something was saved but could not be understood. It stays untouched until the next save. */
  invalid: boolean;
}

export interface SettingsRepo {
  load(): Promise<LoadedSettings>;
  save(settings: Settings): Promise<void>;
}

const RECORD_KEY = 'settings';
const settingsSchema: v.GenericSchema<unknown, Settings> = v.object({ theme: v.picklist(THEMES) });

export function createSettingsRepo(db: GameDb, timeoutMs: number): SettingsRepo {
  return {
    async load() {
      const stored = await withTimeout(db.get('settings', RECORD_KEY), timeoutMs, 'Reading settings');
      if (stored === undefined) return { settings: null, invalid: false };
      const decoded = v.safeParse(settingsSchema, stored);
      return decoded.success
        ? { settings: decoded.output, invalid: false }
        : { settings: null, invalid: true };
    },
    async save(settings) {
      await withTimeout(db.put('settings', settings, RECORD_KEY), timeoutMs, 'Saving settings');
    },
  };
}
