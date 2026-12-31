import type { Theme } from '../../config/settings';
import { Screen } from '../../ui/Screen';
import { useSettings } from './SettingsContext';
import styles from './SettingsScreen.module.css';

const THEME_OPTIONS: readonly { value: Theme; label: string }[] = [
  { value: 'system', label: 'Match device' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export function SettingsScreen() {
  const { settings, updateSettings } = useSettings();
  return (
    <Screen title="Settings">
      <fieldset className={styles.group}>
        <legend className={styles.legend}>Theme</legend>
        <div className={styles.options}>
          {THEME_OPTIONS.map(({ value, label }) => (
            <label key={value} className={styles.option}>
              <input
                type="radio"
                name="theme"
                value={value}
                checked={settings.theme === value}
                onChange={() => { updateSettings({ theme: value }); }}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
    </Screen>
  );
}
