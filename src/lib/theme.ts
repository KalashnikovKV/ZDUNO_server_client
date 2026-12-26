import { createContext, useContext, useEffect } from 'react';
import type { Company, Theme } from '../api/api';

/** The grounds a company may choose, in the order the account page offers them (DESIGN.md). The
 * values are the names the API stores. */
export const THEMES: readonly { value: Theme; label: string }[] = [
  { value: 'form', label: 'Yellow' },
  { value: 'ink', label: 'Sky' },
  { value: 'plum', label: 'Lilac' },
  { value: 'slate', label: 'Grey' },
  { value: 'teal', label: 'Mint' },
];

export function isTheme(value: unknown): value is Theme {
  return THEMES.some((theme) => theme.value === value);
}

/** The company's ground; an unknown or missing value (an older API) means the default yellow. */
export function themeOf(company: Pick<Company, 'theme'> | undefined): Theme {
  const theme = company?.theme;
  return isTheme(theme) ? theme : 'form';
}

/**
 * Puts a ground on <html data-theme>, where zduno.css swaps the colour. The default yellow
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

/** Set by RequireAuth: shows a colour before it is saved, null goes back to the company's own. */
export const ThemePreview = createContext<(theme: Theme | null) => void>(() => undefined);

/** Previews a colour while the calling page is open (the owner trying colours on the account page). */
export function usePreviewTheme(theme: Theme | null) {
  const setPreview = useContext(ThemePreview);
  useEffect(() => {
    setPreview(theme);
    return () => setPreview(null);
  }, [setPreview, theme]);
}
