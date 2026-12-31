import { THEMES, type Theme } from '../config/settings';

/**
 * The theme on screen is decided here, without the database, so that no database
 * failure can change or erase it. The database keeps a copy for export.
 * public/theme-init.js reads the same key before first paint. Keep both in step.
 */
export const THEME_KEY = 'crossword-game.theme';

/** The player's last choice, or null if there is none or localStorage is blocked. */
export function readSavedTheme(): Theme | null {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return THEMES.find((theme) => theme === saved) ?? null;
  } catch {
    return null;
  }
}

/** Call only with a theme the player chose, never with a fallback. */
export function saveTheme(theme: Theme): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    try {
      // Better no early copy than an outdated one: the database then decides.
      localStorage.removeItem(THEME_KEY);
    } catch {
      // Storage is blocked. The theme still applies to this visit.
    }
  }
}

export function showTheme(theme: Theme): void {
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
}
