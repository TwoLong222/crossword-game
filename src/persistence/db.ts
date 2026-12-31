import { openDB } from 'idb';
import { StorageMissingError, withTimeout } from './errors';
import { DB_VERSION, migrate, type GameDb, type GameDbSchema } from './migrations';

export const DB_NAME = 'crossword-game';

interface OpenOptions {
  timeoutMs: number;
  /** Called when a newer version of the game takes over the database. */
  onOutdated: () => void;
}

export async function openDatabase({ timeoutMs, onOutdated }: OpenOptions): Promise<GameDb> {
  if (typeof indexedDB === 'undefined') throw new StorageMissingError('This browser has no IndexedDB');

  const opening = openDB<GameDbSchema>(DB_NAME, DB_VERSION, {
    upgrade: (db, oldVersion) => {
      migrate(db, oldVersion);
    },
    // Another tab needs a newer schema. Let go, so that its upgrade can proceed.
    blocking: (_current, blockedVersion, event) => {
      (event.target as IDBDatabase).close();
      // A null version means the database is being deleted, not upgraded.
      if (blockedVersion !== null) onOutdated();
    },
  });

  try {
    // Some browsers leave an open request pending forever, which would block startup.
    return await withTimeout(opening, timeoutMs, 'Opening the database');
  } catch (error) {
    // If it opens after all, do not leave an unused connection behind.
    opening.then(
      (db) => { db.close(); },
      () => undefined,
    );
    throw error;
  }
}
