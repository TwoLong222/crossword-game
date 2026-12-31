import type { DBSchema, IDBPDatabase } from 'idb';

/** Stored values are `unknown` on purpose: every read must be decoded before use. */
export interface GameDbSchema extends DBSchema {
  settings: { key: string; value: unknown };
}

export type GameDb = IDBPDatabase<GameDbSchema>;

/**
 * One step per schema version, in order. Never edit a released step: add a new one.
 * Each milestone adds the stores it is the first to write.
 */
const MIGRATIONS: readonly ((db: GameDb) => void)[] = [
  (db) => {
    db.createObjectStore('settings');
  },
];

export const DB_VERSION = MIGRATIONS.length;

export function migrate(db: GameDb, fromVersion: number): void {
  for (const step of MIGRATIONS.slice(fromVersion)) step(db);
}
