/**
 * Light or dark: a setting of this device, not of the account. zduno.css follows the device
 * (prefers-color-scheme) unless <html data-mode> says "light" or "dark".
 */
export type Mode = 'system' | 'light' | 'dark';

export const MODES: readonly { value: Mode; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export const MODE_KEY = 'zduno.mode';

/** What this browser remembers; storage may be off (private windows, strict settings). */
export function storedMode(): Mode {
  try {
    const value = window.localStorage.getItem(MODE_KEY);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    return 'system';
  }
}

export function applyMode(mode: Mode) {
  const root = document.documentElement;
  if (mode === 'system') delete root.dataset.mode;
  else root.dataset.mode = mode;
}

/** Switches now and remembers it; if storage refuses, this page still switches. */
export function chooseMode(mode: Mode) {
  applyMode(mode);
  try {
    if (mode === 'system') window.localStorage.removeItem(MODE_KEY);
    else window.localStorage.setItem(MODE_KEY, mode);
  } catch {
    // Not remembered on this device; nothing else to do.
  }
}
