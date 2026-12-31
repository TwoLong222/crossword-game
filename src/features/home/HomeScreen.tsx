import { Link } from 'wouter';
import { APP_NAME, Screen, SCREEN_TITLE_ID } from '../../ui/Screen';
import styles from './HomeScreen.module.css';

const TITLE_TILES = ['C', 'R', 'O', 'S', 'S', 'W', 'O', 'R', 'D'];

/** Plain text, not links, until the milestone that builds each mode. */
const MODES = [
  { name: 'Campaign', description: 'Work through chapters of puzzles and earn stars.' },
  { name: 'Daily Challenge', description: 'One new puzzle a day, the same for everyone.' },
  { name: 'Free Play', description: 'Pick a difficulty and size, then play.' },
] as const;

function HomeHeader() {
  return (
    <header className={styles.hero}>
      <h1 id={SCREEN_TITLE_ID} tabIndex={-1} aria-label={APP_NAME} className={styles.title}>
        <span className={styles.tiles} aria-hidden="true">
          {TITLE_TILES.map((letter, index) => (
            <span key={index} className={styles.tile}>
              {letter}
            </span>
          ))}
        </span>
        <span className={styles.subtitle} aria-hidden="true">
          Game
        </span>
      </h1>
    </header>
  );
}

export function HomeScreen() {
  return (
    <Screen title={APP_NAME} header={<HomeHeader />}>
      <ul className={styles.modes}>
        {MODES.map(({ name, description }) => (
          <li key={name} className={styles.mode}>
            <h2 className={styles.modeTitle}>{name}</h2>
            <p className={styles.muted}>{description}</p>
            <p className={styles.status}>Not available yet</p>
          </li>
        ))}
      </ul>
      <nav className={styles.footer} aria-label="More">
        <Link href="/settings" className={styles.settings}>
          Settings
        </Link>
      </nav>
    </Screen>
  );
}
