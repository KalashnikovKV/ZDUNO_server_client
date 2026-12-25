import { createContext, useContext, useEffect } from 'react';
import type { Company, Theme } from '../api/api';

/** The inks a company may print in, in the order the account page offers them (DESIGN.md). */
export const THEMES: readonly { value: Theme; label: string }[] = [
  { value: 'form', label: 'Form green' },
  { value: 'ink', label: 'Ink blue' },
  { value: 'plum', label: 'Plum' },
  { value: 'slate', label: 'Slate' },
  { value: 'teal', label: 'Teal' },
];

export function isTheme(value: unknown): value is Theme {
  return THEMES.some((theme) => theme.value === value);
}

/** The company's ink; an unknown or missing value (an older API) means the default green. */
export function themeOf(company: Pick<Company, 'theme'> | undefined): Theme {
  const theme = company?.theme;
  return isTheme(theme) ? theme : 'form';
}

/**
 * Puts an ink on <html data-theme>, where zduno.css swaps the form colours. The default green
 * needs no attribute; unmounting (signing out, leaving the signed-in pages) takes it off.
 */
export function useDocumentTheme(theme: Theme | undefined) {
  useEffect(() => {
    const root = document.documentElement;
    if (theme && theme !== 'form') root.dataset.theme = theme;
    else delete root.dataset.theme;
    return () => {
      delete root.dataset.theme;
    };
  }, [theme]);
}

/** Set by RequireAuth: shows an ink before it is saved, null goes back to the company's own. */
export const ThemePreview = createContext<(theme: Theme | null) => void>(() => undefined);

/** Previews an ink while the calling page is open (the owner trying colours on the account page). */
export function usePreviewTheme(theme: Theme | null) {
  const setPreview = useContext(ThemePreview);
  useEffect(() => {
    setPreview(theme);
    return () => setPreview(null);
  }, [setPreview, theme]);
}
