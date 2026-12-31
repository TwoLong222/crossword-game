import type { Settings } from '../config/settings';
import { openDatabase } from './db';
import { classifyStorageError, isNewerDatabaseError, type StorageProblem } from './errors';
import { createMemorySettingsRepo } from './memoryStore';
import type { GameDb } from './migrations';
import { createSettingsRepo, type SettingsRepo } from './settingsRepo';

const TIMEOUT_MS = 4000;

export interface StartState {
  settingsRepo: SettingsRepo;
  /** What the database holds, or null. Says nothing about the theme on screen: see src/app/theme.ts. */
  settings: Settings | null;
  /** False when saves reach memory only. */
  persistent: boolean;
  problem: StorageProblem | null;
  /** Calls back once, at once if it already happened, when a newer version owns the database. */
  onOutdated: (listener: () => void) => () => void;
}

/** Opens storage and loads the settings. Never rejects: the game must start without storage too. */
export async function openStorage(timeoutMs = TIMEOUT_MS): Promise<StartState> {
  let outdated = false;
  const listeners = new Set<() => void>();
  const markOutdated = () => {
    outdated = true;
    for (const listener of listeners) listener();
    listeners.clear();
  };
  const onOutdated = (listener: () => void) => {
    if (outdated) {
      listener();
      return () => undefined;
    }
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  };

  let db: GameDb | undefined;
  try {
    db = await openDatabase({ timeoutMs, onOutdated: markOutdated });
    const settingsRepo = createSettingsRepo(db, timeoutMs);
    const { settings, invalid } = await settingsRepo.load();
    return { settingsRepo, settings, persistent: true, problem: invalid ? 'invalid-settings' : null, onOutdated };
  } catch (error) {
    db?.close();
    const isNewer = isNewerDatabaseError(error);
    if (isNewer) markOutdated();
    return {
      settingsRepo: createMemorySettingsRepo(),
      settings: null,
      persistent: false,
      problem: isNewer ? null : classifyStorageError(error),
      onOutdated,
    };
  }
}
