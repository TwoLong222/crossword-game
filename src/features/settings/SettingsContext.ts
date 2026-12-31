import { createContext, use } from 'react';
import type { Settings } from '../../config/settings';

export interface SettingsContextValue {
  settings: Settings;
  updateSettings: (change: Partial<Settings>) => void;
}

export const SettingsContext = createContext<SettingsContextValue | null>(null);

export function useSettings(): SettingsContextValue {
  const value = use(SettingsContext);
  if (!value) throw new Error('useSettings needs a SettingsContext provider');
  return value;
}
