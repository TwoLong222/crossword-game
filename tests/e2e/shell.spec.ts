import AxeBuilder from '@axe-core/playwright';
import { expect, test, themeOf, type Page } from './fixtures';

const SCREENS = [
  { path: '#/', heading: 'Crossword Game' },
  { path: '#/settings', heading: 'Settings' },
  { path: '#/no-such-page', heading: 'Page not found' },
];
const WIDTHS = [320, 768, 1280];

const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

for (const { path, heading } of SCREENS) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`${heading}: fits every width and passes axe (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(`/${path}`);
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 720 });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, `sideways scrolling at ${String(width)} px`).toBe(0);
        for (const target of await page.locator('a:visible, button:visible, label:visible').all()) {
          expect((await target.boundingBox())?.height).toBeGreaterThanOrEqual(24);
        }
      }
      await page.setViewportSize({ width: 320, height: 720 });
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  }
}

test('follows the device theme until the player chooses one', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const light = await background(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  const dark = await background(page);
  expect(dark).not.toBe(light);

  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByLabel('Light').check();
  expect(await background(page)).toBe(light);
});

test('the chosen theme survives a reload and applies before the app starts', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByLabel('Dark').check();
  await page.reload();
  await expect(page.getByLabel('Dark')).toBeChecked();

  // Without the app's own code, only the early script can set the theme.
  await page.route('**/assets/*.js', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.reload();
  expect(await themeOf(page)).toBe('dark');
});

test('the choice is read from the database, not only from the early mirror', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByLabel('Dark').check();
  await page.evaluate(() => { localStorage.clear(); });
  await page.reload();
  await expect(page.getByLabel('Dark')).toBeChecked();
  expect(await themeOf(page)).toBe('dark');
});

test('navigates by keyboard, moves focus to the new screen and supports Back', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Settings' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeFocused();
  await expect(page).toHaveTitle('Settings – Crossword Game');

  await page.getByRole('radio', { name: 'Match device' }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByLabel('Light')).toBeChecked();

  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: 'Crossword Game' })).toBeFocused();
});

test('makes no request to another origin', async ({ page, baseURL }) => {
  const foreign: string[] = [];
  page.on('request', (request) => { if (!request.url().startsWith(baseURL ?? '')) foreign.push(request.url()); });
  await page.goto('/');
  await page.getByRole('link', { name: 'Settings' }).click();
  expect(foreign).toEqual([]);
});
