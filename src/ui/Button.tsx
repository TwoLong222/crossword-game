import type { ComponentProps } from 'react';
import styles from './Button.module.css';

export function Button(props: Omit<ComponentProps<'button'>, 'className' | 'type'>) {
  return <button type="button" className={styles.button} {...props} />;
}
