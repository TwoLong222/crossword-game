import { Component, useEffect, useRef, type ReactNode } from 'react';
import { Button } from '../ui/Button';
import { APP_NAME } from '../ui/Screen';
import styles from './ErrorBoundary.module.css';

const TITLE = 'Something went wrong';

interface CrashScreenProps {
  onReload: () => void;
  onHome: () => void;
}

function CrashScreen({ onReload, onHome }: CrashScreenProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.title = `${TITLE} – ${APP_NAME}`;
    // The control that had focus is gone. The heading tells screen readers what happened.
    heading.current?.focus();
  }, []);

  return (
    <main className={styles.error}>
      <h1 ref={heading} tabIndex={-1}>{TITLE}</h1>
      <p>This screen ran into an unexpected problem. Go back to Home, or reload to try it again.</p>
      <div className={styles.actions}>
        <Button onClick={onHome}>Home</Button>
        <Button onClick={onReload}>Reload</Button>
      </div>
    </main>
  );
}

/** Starts the app afresh at Home. Works even when nothing else does. */
function restartAtHome() {
  window.location.hash = '#/';
  window.location.reload();
}

interface Props {
  children: ReactNode;
  onReload?: () => void;
  onHome?: () => void;
}

/**
 * Last resort for unexpected errors: always leaves the player a way forward.
 * Give it a `key` that changes on navigation, so that leaving the screen clears the error.
 */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <CrashScreen
        onReload={this.props.onReload ?? (() => { window.location.reload(); })}
        onHome={this.props.onHome ?? restartAtHome}
      />
    );
  }
}
