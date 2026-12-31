import { useEffect, type ReactNode } from 'react';
import { Link } from 'wouter';
import styles from './Screen.module.css';

export const APP_NAME = 'Crossword Game';
/** The heading that receives focus after navigation. See RouteFocus in src/app/App.tsx. */
export const SCREEN_TITLE_ID = 'screen-title';

interface ScreenProps {
  title: string;
  /** Replaces the standard header. It must contain an h1 with SCREEN_TITLE_ID. */
  header?: ReactNode;
  children: ReactNode;
}

export function Screen({ title, header, children }: ScreenProps) {
  useEffect(() => {
    document.title = title === APP_NAME ? APP_NAME : `${title} – ${APP_NAME}`;
  }, [title]);

  return (
    <main className={styles.screen}>
      {header ?? (
        <header className={styles.header}>
          <Link href="/" className={styles.back}>
            Home
          </Link>
          <h1 id={SCREEN_TITLE_ID} tabIndex={-1} className={styles.title}>
            {title}
          </h1>
        </header>
      )}
      {children}
    </main>
  );
}
