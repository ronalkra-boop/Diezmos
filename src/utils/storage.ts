import type { AppSettings, TitheEntry } from '../types';

const LEGACY_ENTRIES_KEY = 'control_diezmos_entries_v1';
const ENTRIES_KEY = 'control_diezmos_entries_v2';
const SETTINGS_KEY = 'control_diezmos_settings_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  defaultPercentage: 15,
  roundingStep: 1000,
  reminderDay: 'Domingo',
  overdueThresholdDays: 7,
  churchName: 'Mi Iglesia',
};

export function loadEntries(): TitheEntry[] {
  try {
    // Remove legacy v1 demo entries once so the app starts completely clean for real data
    if (window.localStorage.getItem(LEGACY_ENTRIES_KEY) !== null) {
      window.localStorage.removeItem(LEGACY_ENTRIES_KEY);
    }

    const raw = window.localStorage.getItem(ENTRIES_KEY);
    if (!raw) {
      window.localStorage.setItem(ENTRIES_KEY, JSON.stringify([]));
      return [];
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Fallback cleanly to empty array if storage is unavailable or corrupted
  }
  return [];
}

export function saveEntries(entries: TitheEntry[]): void {
  try {
    window.localStorage.setItem(ENTRIES_KEY, JSON.stringify(entries));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors cleanly
  }
}
