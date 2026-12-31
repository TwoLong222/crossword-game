export type StorageProblem =
  /** The browser refuses or lacks storage. */
  | 'blocked'
  /** Storage did not answer in time. */
  | 'timeout'
  /** No space left. */
  | 'full'
  /** Any other storage failure. */
  | 'failed'
  /** Storage works, but the saved settings were unreadable. */
  | 'invalid-settings';

export class StorageTimeoutError extends Error {
  override name = 'StorageTimeoutError';
}

export class StorageMissingError extends Error {
  override name = 'StorageMissingError';
}

function nameOf(error: unknown): string {
  // DOMException is not an Error in every environment, so look at the name alone.
  return typeof error === 'object' && error !== null && 'name' in error ? String(error.name) : '';
}

/** The database was upgraded by a newer version of the game. */
export function isNewerDatabaseError(error: unknown): boolean {
  return nameOf(error) === 'VersionError';
}

export function classifyStorageError(error: unknown): StorageProblem {
  switch (nameOf(error)) {
    case 'StorageMissingError':
    case 'SecurityError':
    case 'NotAllowedError':
      return 'blocked';
    case 'StorageTimeoutError':
      return 'timeout';
    case 'QuotaExceededError':
      return 'full';
    default:
      return 'failed';
  }
}

/** Rejects if `work` has not settled in time. The work itself cannot be cancelled. */
export async function withTimeout<T>(work: Promise<T>, timeoutMs: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new StorageTimeoutError(`${what} took longer than ${String(timeoutMs)} ms`));
    }, timeoutMs);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
