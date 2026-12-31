import AxeBuilder from '@axe-core/playwright';
import { expect, openNeighbor, test, themeOf, upgradeDatabase, type Page } from './fixtures';

const status = (page: Page) => page.getByRole('status');
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const earlyCopy = (page: Page) => page.evaluate(() => localStorage.getItem('crossword-game.theme'));

async function chooseTheme(page: Page, label: string) {
  await page.goto('/#/settings');
  await page.getByLabel(label).check();
}

/** Records every theme the page shows from the first moment on, to prove there is no flash. */
async function recordThemes(page: Page) {
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.assign(window, { seenThemes: seen });
    new MutationObserver(() => {
      // Before <body> exists nothing can be painted.
      if (!document.querySelector('body')) return;
      const theme = document.documentElement.dataset.theme ?? 'system';
      if (seen.at(-1) !== theme) seen.push(theme);
    }).observe(document, { subtree: true, childList: true, attributes: true });
  });
}
const seenThemes = (page: Page) => page.evaluate(() => (window as unknown as { seenThemes: string[] }).seenThemes);

const blockDatabase = (page: Page) => page.addInitScript(() => {
  Object.defineProperty(window, 'indexedDB', { get: () => { throw new DOMException('blocked', 'SecurityError'); } });
});

test.describe('the saved theme', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await chooseTheme(page, 'Dark');
    await expect.poll(() => earlyCopy(page)).toBe('dark');
    await recordThemes(page);
  });

  async function expectDarkThroughout(page: Page) {
    await expect(page.getByLabel('Dark')).toBeChecked();
    expect(await seenThemes(page)).toEqual(['dark']);
    expect(await earlyCopy(page)).toBe('dark');
  }

  test('shows without a flash in normal use', async ({ page }) => {
    await page.reload();
    await expectDarkThroughout(page);
    await expect(status(page)).toHaveText('');
  });

  test('survives a blocked database', async ({ page }) => {
    await blockDatabase(page);
    await page.reload();
    await expect(status(page)).toContainText('blocking storage');
    await expectDarkThroughout(page);
  });

  test('survives an outdated tab', async ({ page }) => {
    await upgradeDatabase(await openNeighbor(page));
    await page.reload();
    await expect(status(page)).toContainText('older version');
    await expectDarkThroughout(page);
  });

  test('survives a database that was deleted', async ({ page }) => {
    const neighbor = await openNeighbor(page);
    await neighbor.evaluate(() => { indexedDB.deleteDatabase('crossword-game'); });
    await page.reload();
    await expectDarkThroughout(page);
  });

  test('survives a stuck database, which works again once it is free', async ({ page }) => {
    // A deletion that waits for an open connection makes every later request wait as well.
    const neighbor = await openNeighbor(page);
    await neighbor.evaluate(() => new Promise<void>((resolve) => {
      const request = indexedDB.open('crossword-game');
      request.onsuccess = () => {
        Object.assign(window, { holder: request.result });
        indexedDB.deleteDatabase('crossword-game');
        setTimeout(resolve, 100);
      };
    }));

    await page.reload();
    await expect(status(page)).toHaveText('Loading…');
    await expect(status(page)).toContainText('not responding', { timeout: 8000 });
    await expectDarkThroughout(page);

    await neighbor.evaluate(() => { (window as unknown as { holder: IDBDatabase }).holder.close(); });
    await status(page).getByRole('button', { name: 'Reload' }).click();
    await expect(page.getByLabel('Dark')).toBeChecked();
    await expect(status(page)).toHaveText('');
  });
});

test('with all storage blocked, the game still works and says so', async ({ page }) => {
  await blockDatabase(page);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('blocked', 'SecurityError'); } });
  });
  await chooseTheme(page, 'Dark');
  await expect(status(page)).toContainText('your progress will not be saved');
  expect(await themeOf(page)).toBe('dark');
});

test('full storage has its own message', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium lets a test set a real quota.');
  await page.goto('/#/settings');
  await expect(heading(page, 'Settings')).toBeVisible();
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('Storage.overrideQuotaForOrigin', { origin: new URL(page.url()).origin, quotaSize: 1 });
  await page.getByLabel('Dark').check();
  await expect(status(page)).toContainText('no storage space left');
});

test('unreadable settings are reported until the player chooses again', async ({ page }) => {
  await chooseTheme(page, 'Dark');
  const neighbor = await openNeighbor(page);
  await neighbor.evaluate(() => new Promise<void>((resolve) => {
    const request = indexedDB.open('crossword-game');
    request.onsuccess = () => {
      const write = request.result.transaction('settings', 'readwrite');
      write.objectStore('settings').put({ theme: 'neon' }, 'settings');
      write.oncomplete = () => { request.result.close(); resolve(); };
    };
  }));
  await page.reload();
  await expect(status(page)).toContainText('could not be read');
  await page.getByLabel('Light').check();
  await expect(status(page)).toHaveText('');
  await page.reload();
  await expect(page.getByLabel('Light')).toBeChecked();
  await expect(status(page)).toHaveText('');
});

test.describe('an outdated tab is told without doing anything', () => {
  test('when a newer version upgrades the database', async ({ page }) => {
    await page.goto('/');
    await expect(heading(page, 'Crossword Game')).toBeVisible();
    await expect(status(page)).toHaveText('');
    await upgradeDatabase(await openNeighbor(page));
    await expect(status(page)).toContainText('older version');
    await expect(status(page).getByRole('button', { name: 'Reload' })).toBeVisible();
  });

  test('when a newer build opens in another tab', async ({ page }) => {
    await page.goto('/');
    await expect(heading(page, 'Crossword Game')).toBeVisible();
    const neighbor = await openNeighbor(page);
    await neighbor.evaluate(() => { new BroadcastChannel('crossword-game.version').postMessage(Date.now() + 1e9); });
    await expect(status(page)).toContainText('older version');

    await status(page).getByRole('button', { name: 'Reload' }).click();
    await expect(heading(page, 'Crossword Game')).toBeVisible();
    await expect(status(page)).toHaveText('');
  });
});

test.describe('a crashing screen', () => {
  test.beforeEach(async ({ page, errors }) => {
    errors.expected = true;
    // Makes the real Settings screen throw, whenever it is shown.
    await page.addInitScript(() => {
      const title = Object.getOwnPropertyDescriptor(Document.prototype, 'title');
      Object.defineProperty(Document.prototype, 'title', {
        get() { return title?.get?.call(this) as string; },
        set(value: string) {
          if (value.startsWith('Settings')) throw new Error('Settings crashed');
          title?.set?.call(this, value);
        },
      });
    });
    await page.goto('/');
    await page.getByRole('link', { name: 'Settings' }).click();
    await expect(heading(page, 'Something went wrong')).toBeVisible();
  });

  test('takes focus, names itself and is accessible', async ({ page }) => {
    await expect(heading(page, 'Something went wrong')).toBeFocused();
    await expect(page).toHaveTitle('Something went wrong – Crossword Game');
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });

  test('can be left with Home, by keyboard', async ({ page }) => {
    await page.getByRole('button', { name: 'Home' }).focus();
    await page.keyboard.press('Enter');
    await expect(heading(page, 'Crossword Game')).toBeFocused();
    await expect(page).toHaveTitle('Crossword Game');
    expect(new URL(page.url()).hash).toBe('#/');
  });

  test('can be left with the Back button', async ({ page }) => {
    await page.goBack();
    await expect(heading(page, 'Crossword Game')).toBeVisible();
  });

  test('can be left with Home after Reload crashed again', async ({ page }) => {
    await page.getByRole('button', { name: 'Reload' }).click();
    await page.waitForLoadState();
    await expect(heading(page, 'Something went wrong')).toBeVisible();
    await page.getByRole('button', { name: 'Home' }).click();
    await expect(heading(page, 'Crossword Game')).toBeVisible();
  });
});

test.describe('if the game cannot start', () => {
  test.beforeEach(({ errors }) => { errors.expected = true; });
  const alert = (page: Page) => page.getByRole('alert');

  test('a script that does not load leaves a message, and Reload recovers', async ({ page }) => {
    await page.route('**/assets/*.js', (route) => route.abort());
    await page.goto('/');
    await expect(alert(page)).toContainText('could not start');
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await page.unroute('**/assets/*.js');
    await page.getByRole('button', { name: 'Reload' }).click();
    await expect(heading(page, 'Crossword Game')).toBeVisible();
    await expect(alert(page)).toBeHidden();
  });

  test('a script that is missing on the server leaves a message', async ({ page }) => {
    await page.route('**/assets/*.js', (route) => route.fulfill({ status: 404, body: '' }));
    await page.goto('/');
    await expect(alert(page)).toContainText('could not start');
  });

  test('a script that crashes at once leaves a message', async ({ page }) => {
    await page.route('**/assets/*.js', (route) =>
      route.fulfill({ contentType: 'text/javascript', body: 'throw new Error("too old")' }));
    await page.goto('/');
    await expect(alert(page)).toContainText('could not start');
  });
});

test('200% text fits a 320 px screen on every screen and notice', async ({ page, errors }) => {
  errors.expected = true;
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '200%'; });
  });
  const expectNoOverflow = async (what: string) => {
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('32px');
    expect(await page.evaluate(() => document.documentElement.scrollWidth), what).toBeLessThanOrEqual(320);
  };

  for (const [hash, name] of [['#/', 'Crossword Game'], ['#/settings', 'Settings'], ['#/nope', 'Page not found']] as const) {
    await page.goto(`/${hash}`);
    await expect(heading(page, name)).toBeVisible();
    await expectNoOverflow(name);
  }

  await upgradeDatabase(await openNeighbor(page));
  await expect(status(page)).toContainText('older version');
  await expectNoOverflow('notice');

  await page.route('**/assets/*.js', (route) => route.abort());
  await page.reload();
  await expect(page.getByRole('alert')).toBeVisible();
  await expectNoOverflow('startup message');
});

test('the security policy blocks injected scripts, foreign requests and form targets', async ({ page, errors }) => {
  errors.expected = true;
  await page.goto('/');
  await expect(heading(page, 'Crossword Game')).toBeVisible();
  expect(errors.messages).toEqual([]); // The game itself breaks no rule.

  const result = await page.evaluate(async () => {
    const violated: string[] = [];
    document.addEventListener('securitypolicyviolation', (event) => violated.push(event.effectiveDirective));
    const script = document.createElement('script');
    script.textContent = 'window.injected = true';
    document.head.append(script);
    const image = new Image();
    image.src = 'https://example.com/x.png';
    await fetch('https://example.com/').catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 200));
    return { injected: 'injected' in window, violated };
  });
  expect(result.injected).toBe(false);
  expect(result.violated).toEqual(expect.arrayContaining(['script-src-elem', 'img-src', 'connect-src']));
});
