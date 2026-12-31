import { IDBFactory } from 'fake-indexeddb';
import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { DB_NAME } from './db';
import { classifyStorageError, StorageTimeoutError, type StorageProblem } from './errors';
import { DB_VERSION, migrate } from './migrations';
import { openStorage } from './storage';

const SHORT = 60;

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});
afterEach(() => { vi.restoreAllMocks(); });

/** Fails the test, instead of hanging it, when something never settles. */
function settles<T>(work: Promise<T>): Promise<T> {
  return Promise.race([
    work,
    new Promise<never>((_resolve, reject) => setTimeout(() => { reject(new Error('never settled')); }, 1000)),
  ]);
}

/** Queues a deletion behind an open connection. Every later open request then waits for real. */
async function jamDatabase() {
  const holder = await openDB(DB_NAME, DB_VERSION, { upgrade: (db, from) => { migrate(db as never, from); } });
  indexedDB.deleteDatabase(DB_NAME);
  await new Promise((resolve) => setTimeout(resolve, 20));
  return { release: () => { holder.close(); } };
}

/** Keeps a write transaction busy. Every other read and write of the store then waits for real. */
async function jamStore() {
  const holder = await openDB(DB_NAME, DB_VERSION, { upgrade: (db, from) => { migrate(db as never, from); } });
  let busy = true;
  const store = holder.transaction('settings', 'readwrite').store;
  const loop = () => { if (busy) void store.get('x').then(loop); };
  loop();
  return { release: () => { busy = false; holder.close(); } };
}

describe('opening storage', () => {
  test('migrates an empty database to the current version', async () => {
    const state = await openStorage();
    expect(state).toMatchObject({ settings: null, persistent: true, problem: null });
    const db = await openDB(DB_NAME);
    expect(db.version).toBe(DB_VERSION);
    expect([...db.objectStoreNames]).toEqual(['settings']);
    db.close();
  });

  test('a database already at the current version runs no migration step', () => {
    const untouched = new Proxy({}, { get: () => { throw new Error('touched'); } });
    expect(() => { migrate(untouched as never, DB_VERSION); }).not.toThrow();
  });

  test('returns what was saved after reopening', async () => {
    await (await openStorage()).settingsRepo.save({ theme: 'dark' });
    expect(await openStorage()).toMatchObject({ settings: { theme: 'dark' }, problem: null });
  });

  test.each([{ theme: 'neon' }, {}, null, 'dark', 42])(
    'reports invalid stored settings and leaves them untouched: %j',
    async (stored) => {
      const { settingsRepo } = await openStorage();
      await settingsRepo.save(stored as never);

      expect(await openStorage()).toMatchObject({ settings: null, persistent: true, problem: 'invalid-settings' });

      const db = await openDB(DB_NAME);
      expect(await db.get('settings', 'settings')).toEqual(stored);
      db.close();
    },
  );
});

describe('storage that cannot be used', () => {
  test('a refused database counts as blocked, and the game keeps settings in memory', async () => {
    vi.spyOn(indexedDB, 'open').mockImplementation(() => { throw new DOMException('no', 'SecurityError'); });
    const state = await openStorage();
    expect(state).toMatchObject({ settings: null, persistent: false, problem: 'blocked' });
    await state.settingsRepo.save({ theme: 'light' });
    expect(await state.settingsRepo.load()).toEqual({ settings: { theme: 'light' }, invalid: false });
  });

  test('a browser without IndexedDB counts as blocked', async () => {
    // @ts-expect-error Simulates a browser without IndexedDB.
    globalThis.indexedDB = undefined;
    expect(await openStorage()).toMatchObject({ persistent: false, problem: 'blocked' });
  });

  test.each<[unknown, StorageProblem]>([
    [new DOMException('', 'SecurityError'), 'blocked'],
    [new DOMException('', 'QuotaExceededError'), 'full'],
    [new StorageTimeoutError('late'), 'timeout'],
    [new DOMException('', 'UnknownError'), 'failed'],
    [new DOMException('', 'AbortError'), 'failed'],
    [new TypeError('surprise'), 'failed'],
    ['not even an error', 'failed'],
  ])('classifies %s as %s', (error, problem) => {
    expect(classifyStorageError(error)).toBe(problem);
  });
});

describe('storage that is stuck', () => {
  test('gives up on a database that never opens, then recovers once it is free', async () => {
    const jam = await jamDatabase();
    expect(await settles(openStorage(SHORT))).toMatchObject({ persistent: false, problem: 'timeout' });

    jam.release();
    await new Promise((resolve) => setTimeout(resolve, 30));
    const recovered = await settles(openStorage());
    expect(recovered).toMatchObject({ persistent: true, problem: null });
    await recovered.settingsRepo.save({ theme: 'dark' });
    expect(await openStorage()).toMatchObject({ settings: { theme: 'dark' } });
  });

  test('a connection that opens after the timeout is closed again', async () => {
    const jam = await jamDatabase();
    await settles(openStorage(SHORT));
    jam.release();
    const close = vi.spyOn(IDBDatabase.prototype, 'close');
    await vi.waitFor(() => { expect(close).toHaveBeenCalledOnce(); });
  });

  test('gives up on a read that never finishes', async () => {
    const jam = await jamStore();
    expect(await settles(openStorage(SHORT))).toMatchObject({ settings: null, persistent: false, problem: 'timeout' });
    jam.release();
  });

  test('gives up on a save that never finishes, and a later save works', async () => {
    const { settingsRepo } = await openStorage(SHORT);
    const jam = await jamStore();
    const error: unknown = await settles(settingsRepo.save({ theme: 'dark' }).then(() => null, (reason: unknown) => reason));
    expect(classifyStorageError(error)).toBe('timeout');

    jam.release();
    await settles(settingsRepo.save({ theme: 'light' }));
    expect(await openStorage()).toMatchObject({ settings: { theme: 'light' } });
  });
});

describe('outdated version', () => {
  test('a newer database is reported and left unchanged', async () => {
    const newer = await openDB(DB_NAME, DB_VERSION + 1, { upgrade: (db) => { db.createObjectStore('future'); } });
    newer.close();

    const state = await openStorage();
    const listener = vi.fn();
    state.onOutdated(listener);
    expect(listener).toHaveBeenCalledOnce();
    expect(state).toMatchObject({ settings: null, persistent: false, problem: null });

    const after = await openDB(DB_NAME);
    expect(after.version).toBe(DB_VERSION + 1);
    expect([...after.objectStoreNames]).toEqual(['future']);
    after.close();
  });

  test('a running tab is told at once when a newer version takes over, and does not hold it up', async () => {
    const state = await openStorage();
    const listener = vi.fn();
    const stopped = vi.fn();
    state.onOutdated(listener);
    state.onOutdated(stopped)();

    const upgraded = await settles(openDB(DB_NAME, DB_VERSION + 1));
    expect(upgraded.version).toBe(DB_VERSION + 1);
    expect(listener).toHaveBeenCalledOnce();
    expect(stopped).not.toHaveBeenCalled();
    upgraded.close();
  });

  test('deleting the database is not mistaken for a newer version', async () => {
    const state = await openStorage();
    const listener = vi.fn();
    state.onOutdated(listener);
    indexedDB.deleteDatabase(DB_NAME);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(listener).not.toHaveBeenCalled();
  });
});
