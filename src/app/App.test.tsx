import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Theme } from '../config/settings';
import type { StorageProblem } from '../persistence/errors';
import { createMemorySettingsRepo } from '../persistence/memoryStore';
import type { StartState } from '../persistence/storage';
import { App } from './App';
import { ErrorBoundary } from './ErrorBoundary';
import { THEME_KEY } from './theme';

const BUILD = 100;

function startState(change: Partial<StartState> = {}): StartState {
  return {
    settingsRepo: createMemorySettingsRepo(),
    settings: null,
    persistent: true,
    problem: null,
    onOutdated: () => () => undefined,
    ...change,
  };
}

async function renderApp(change: Partial<StartState> = {}, savedTheme: Theme | null = null) {
  if (savedTheme) localStorage.setItem(THEME_KEY, savedTheme);
  const start = Promise.resolve(startState(change));
  await act(async () => {
    render(<App start={start} savedTheme={savedTheme} build={BUILD} />);
    await start;
  });
}

/** Picks a theme and lets the resulting save settle. */
async function choose(label: string) {
  await act(async () => {
    fireEvent.click(screen.getByLabelText(label));
    await Promise.resolve();
  });
}

const shownTheme = () => document.documentElement.dataset.theme ?? 'system';
const earlyCopy = () => localStorage.getItem(THEME_KEY);
const notice = () => screen.getByRole('status').textContent;

beforeEach(() => {
  window.scrollTo = vi.fn();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  window.location.hash = '#/settings';
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test('shows a loading state until storage has answered', () => {
  render(<App start={new Promise(() => undefined)} savedTheme={null} build={BUILD} />);
  expect(screen.getByRole('status').textContent).toContain('Loading');
});

describe('theme', () => {
  test.each<[string, Partial<StartState>]>([
    ['blocked storage', { persistent: false, problem: 'blocked' }],
    ['a storage timeout', { persistent: false, problem: 'timeout' }],
    ['full storage', { persistent: false, problem: 'full' }],
    ['another storage failure', { persistent: false, problem: 'failed' }],
    ['unreadable settings', { problem: 'invalid-settings' }],
    ['an outdated tab', { persistent: false, onOutdated: (listener) => { listener(); return () => undefined; } }],
    ['a database that was emptied', {}],
    ['a database that is behind', { settings: { theme: 'light' } }],
  ])('the saved theme survives %s', async (_name, change) => {
    await renderApp(change, 'dark');
    expect(shownTheme()).toBe('dark');
    expect(earlyCopy()).toBe('dark');
    expect(screen.getByLabelText<HTMLInputElement>('Dark').checked).toBe(true);
  });

  test('storage failures never invent a saved theme', async () => {
    await renderApp({ persistent: false, problem: 'blocked' });
    expect(shownTheme()).toBe('system');
    expect(earlyCopy()).toBeNull();
  });

  test('without the early copy, the database decides and the copy is restored', async () => {
    await renderApp({ settings: { theme: 'dark' } });
    expect(shownTheme()).toBe('dark');
    expect(earlyCopy()).toBe('dark');
  });

  test('a new choice shows at once and is kept, even when the database fails', async () => {
    const save = vi.fn().mockRejectedValue(new DOMException('', 'QuotaExceededError'));
    await renderApp({ settingsRepo: { load: vi.fn(), save } }, 'dark');
    await choose('Light');
    expect(shownTheme()).toBe('light');
    expect(earlyCopy()).toBe('light');
    await choose('Match device');
    expect(shownTheme()).toBe('system');
    expect(earlyCopy()).toBe('system');
  });
});

describe('notices', () => {
  test.each<[StorageProblem, RegExp, boolean]>([
    ['blocked', /browser is blocking storage/, false],
    ['timeout', /not responding/, true],
    ['full', /no storage space left/, false],
    ['failed', /not working properly/, true],
    ['invalid-settings', /could not be read/, false],
  ])('"%s" has its own message', async (problem, message, canReload) => {
    await renderApp({ problem });
    expect(notice()).toMatch(message);
    expect(screen.queryByRole('button', { name: 'Reload' }) !== null).toBe(canReload);
  });

  test.each([
    [new DOMException('', 'QuotaExceededError'), /no storage space left/],
    [new DOMException('', 'UnknownError'), /not working properly/],
  ])('a failed save explains %s, and a working save clears it', async (error, message) => {
    const save = vi.fn().mockRejectedValueOnce(error).mockResolvedValue(undefined);
    await renderApp({ settingsRepo: { load: vi.fn(), save } });
    await choose('Dark');
    expect(notice()).toMatch(message);
    await choose('Light');
    expect(notice()).toBe('');
  });

  test('choosing settings again clears the notice about unreadable ones', async () => {
    await renderApp({ problem: 'invalid-settings' });
    await choose('Dark');
    expect(notice()).toBe('');
  });

  test('saving to memory does not clear the notice about blocked storage', async () => {
    await renderApp({ persistent: false, problem: 'blocked' });
    await choose('Dark');
    expect(notice()).toMatch(/blocking storage/);
  });
});

describe('outdated tab', () => {
  test('is told as soon as the database is taken over, without saving anything', async () => {
    let takeOver: () => void = () => undefined;
    const save = vi.fn();
    await renderApp({
      settingsRepo: { load: vi.fn(), save },
      onOutdated: (listener) => { takeOver = listener; return () => undefined; },
    });
    expect(notice()).toBe('');
    act(() => { takeOver(); });
    expect(notice()).toMatch(/older version.*Reload/);
    expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
  });

  test('is told when a newer build opens in another tab, and other problems do not hide it', async () => {
    const save = vi.fn().mockRejectedValue(new Error('closed'));
    await renderApp({ settingsRepo: { load: vi.fn(), save } });
    const otherTab = new BroadcastChannel('crossword-game.version');
    await act(async () => {
      otherTab.postMessage(BUILD + 1);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    otherTab.close();
    expect(notice()).toMatch(/older version/);
    await choose('Dark');
    expect(notice()).toMatch(/older version/);
  });
});

describe('crash screen', () => {
  const Broken = () => { throw new Error('boom'); };

  test('explains itself, takes focus and offers both ways out', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onReload = vi.fn();
    const onHome = vi.fn();
    render(<ErrorBoundary onReload={onReload} onHome={onHome}><Broken /></ErrorBoundary>);

    expect(document.title).toBe('Something went wrong – Crossword Game');
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(onReload).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    expect(onHome).toHaveBeenCalledOnce();
  });
});
