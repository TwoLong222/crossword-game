import type { StorageProblem } from '../persistence/errors';
import { Button } from '../ui/Button';
import styles from './StorageNotice.module.css';

export type Notice = StorageProblem | 'outdated';

const NOTICES: Record<Notice, { text: string; canReload: boolean }> = {
  outdated: {
    text: 'This tab is running an older version of the game. Reload it so that your progress keeps being saved.',
    canReload: true,
  },
  blocked: {
    text: 'Your browser is blocking storage. You can still play, but your progress will not be saved.',
    canReload: false,
  },
  timeout: {
    text: 'Storage is not responding. You can still play, but your progress may not be saved. Reloading may help.',
    canReload: true,
  },
  full: {
    text: 'There is no storage space left, so your latest change may not be saved. Free up some space, then try again.',
    canReload: false,
  },
  failed: {
    text: 'Storage is not working properly. You can still play, but your progress may not be saved. Reloading may help.',
    canReload: true,
  },
  'invalid-settings': {
    text: 'Your saved settings could not be read, so some may have been reset. Choose them again in Settings.',
    canReload: false,
  },
};

export function StorageNotice({ notice }: { notice: Notice | null }) {
  const content = notice && NOTICES[notice];
  // The live region stays mounted so that a message appearing later is announced.
  return (
    <div role="status">
      {content && (
        <div className={styles.notice}>
          <p>{content.text}</p>
          {content.canReload && <Button onClick={() => { window.location.reload(); }}>Reload</Button>}
        </div>
      )}
    </div>
  );
}
