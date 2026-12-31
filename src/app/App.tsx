import { Suspense, use, useEffect, useMemo, useRef, useState } from 'react';
import { Router, useLocation } from 'wouter';
import { useHashLocation } from 'wouter/use-hash-location';
import { DEFAULT_SETTINGS, type Settings, type Theme } from '../config/settings';
import { SettingsContext, type SettingsContextValue } from '../features/settings/SettingsContext';
import { classifyStorageError } from '../persistence/errors';
import type { StartState } from '../persistence/storage';
import { SCREEN_TITLE_ID } from '../ui/Screen';
import styles from './App.module.css';
import { ErrorBoundary } from './ErrorBoundary';
import { Routes } from './routes';
import { StorageNotice } from './StorageNotice';
import { saveTheme, showTheme } from './theme';
import { watchForNewerBuild } from './versionChannel';

/** After navigation, moves focus to the new heading so screen readers announce the screen. */
function RouteFocus() {
  const [location] = useLocation();
  const previous = useRef(location);
  useEffect(() => {
    if (previous.current === location) return;
    previous.current = location;
    window.scrollTo(0, 0);
    document.getElementById(SCREEN_TITLE_ID)?.focus();
  }, [location]);
  return null;
}

function Screens() {
  const [location, navigate] = useLocation();
  // At Home, going Home would change nothing, so the boundary's full restart is used instead.
  const goHome = location === '/' ? undefined : () => { navigate('/'); };
  return (
    <>
      <ErrorBoundary key={location} {...(goHome && { onHome: goHome })}>
        <Routes />
      </ErrorBoundary>
      <RouteFocus />
    </>
  );
}

interface AppProps {
  start: Promise<StartState>;
  /** From readSavedTheme(). It wins over the database, which may be missing or behind. */
  savedTheme: Theme | null;
  build: number;
}

function Shell({ start, savedTheme, build }: AppProps) {
  const { settingsRepo, settings: stored, persistent, problem: startProblem, onOutdated } = use(start);
  const [settings, setSettings] = useState<Settings>(() => ({
    ...DEFAULT_SETTINGS,
    ...stored,
    ...(savedTheme && { theme: savedTheme }),
  }));
  const [problem, setProblem] = useState(startProblem);
  const [outdated, setOutdated] = useState(false);

  useEffect(() => { showTheme(settings.theme); }, [settings.theme]);

  useEffect(() => {
    // The early copy is missing but the database has the player's choice: restore the copy.
    if (!savedTheme && stored) saveTheme(stored.theme);
  }, [savedTheme, stored]);

  useEffect(() => {
    const markOutdated = () => { setOutdated(true); };
    const stopDatabase = onOutdated(markOutdated);
    const stopChannel = watchForNewerBuild(build, markOutdated);
    return () => {
      stopDatabase();
      stopChannel();
    };
  }, [onOutdated, build]);

  const context = useMemo<SettingsContextValue>(
    () => ({
      settings,
      updateSettings: (change) => {
        const next: Settings = { ...settings, ...change };
        setSettings(next);
        if (change.theme) saveTheme(change.theme);
        settingsRepo.save(next).then(
          // Without a database a "successful" save reaches memory only: keep the notice.
          () => { if (persistent) setProblem(null); },
          (error: unknown) => { setProblem(classifyStorageError(error)); },
        );
      },
    }),
    [settings, settingsRepo, persistent],
  );

  return (
    <SettingsContext value={context}>
      <StorageNotice notice={outdated ? 'outdated' : problem} />
      <Router hook={useHashLocation}>
        <Screens />
      </Router>
    </SettingsContext>
  );
}

export function App(props: AppProps) {
  return (
    <ErrorBoundary>
      <Suspense fallback={<p role="status" className={styles.loading}>Loading…</p>}>
        <Shell {...props} />
      </Suspense>
    </ErrorBoundary>
  );
}
