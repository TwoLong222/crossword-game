import { test as base, type Page } from '@playwright/test';
import { expect } from '@playwright/test';

export { expect, type Page };

interface Fixtures {
  /** Unexpected page and console errors, CSP violations included. Any entry fails the test. */
  errors: { messages: string[]; expected: boolean };
}

export const test = base.extend<Fixtures>({
  errors: [
    async ({ page }, use) => {
      const errors = { messages: [] as string[], expected: false };
      page.on('pageerror', (error) => errors.messages.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.messages.push(message.text()); });
      await use(errors);
      if (!errors.expected) expect(errors.messages).toEqual([]);
    },
    { auto: true },
  ],
});

export const themeOf = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme ?? 'system');

/** A page of the same site that does not run the game, for playing the part of "another tab". */
export async function openNeighbor(page: Page): Promise<Page> {
  const neighbor = await page.context().newPage();
  await neighbor.goto('/favicon.svg');
  return neighbor;
}

/** Upgrades the database the way a newer version of the game would. */
export const upgradeDatabase = (neighbor: Page) =>
  neighbor.evaluate(() => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('crossword-game', 99);
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => { reject(request.error ?? new Error('upgrade failed')); };
  }));
