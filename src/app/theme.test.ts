import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { readSavedTheme, saveTheme, THEME_KEY } from './theme';

beforeEach(() => { localStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); });

test('reads back every theme, including the explicit choice to match the device', () => {
  for (const theme of ['light', 'dark', 'system'] as const) {
    saveTheme(theme);
    expect(readSavedTheme()).toBe(theme);
  }
});

test.each([null, '', 'neon', 'DARK'])('treats %j as no choice', (value) => {
  if (value !== null) localStorage.setItem(THEME_KEY, value);
  expect(readSavedTheme()).toBeNull();
});

test('drops the early copy if it cannot be updated, so an old choice never returns', () => {
  saveTheme('dark');
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('', 'QuotaExceededError'); });
  saveTheme('light');
  expect(readSavedTheme()).toBeNull();
});

test('survives blocked storage', () => {
  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new DOMException('', 'SecurityError'); });
  expect(readSavedTheme()).toBeNull();
  expect(() => { saveTheme('dark'); }).not.toThrow();
});
