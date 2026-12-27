import { useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useMeQuery } from '../api/api';
import { errorMessage, errorStatus } from '../api/errors';
import type { Theme } from '../api/types';
import { ThemePreview, themeOf, useDocumentTheme } from '../lib/theme';
import { TitlePage } from './TitlePage';

/** Why the sign-in page opened: set when a session ended while the panel was in use. */
export interface SignInState {
  signedOut?: 'session' | 'temporary';
}

interface RequireAuthProps {
  children: ReactNode;
  /** The only page open while a temporary password is still in use. */
  passwordPage?: boolean;
}

export function RequireAuth({ children, passwordPage }: RequireAuthProps) {
  const location = useLocation();
  const { data: me, error, isLoading, refetch } = useMeQuery();
  // The company's ink on every signed-in page, the presenter screen too; gone once signed out.
  const [preview, setPreview] = useState<Theme | null>(null);
  useDocumentTheme(me && !error ? (preview ?? themeOf(me.company)) : undefined);

  if (isLoading) return <TitlePage title="Opening ZDUNO…" busy />;
  if (errorStatus(error) === 401) {
    const next =
      location.pathname === '/' ? '' : `?next=${encodeURIComponent(location.pathname + location.search)}`;
    // The profile from before the 401 means the session ended while the panel was open: too long
    // idle, a temporary password past its 7 days, a reset or "Sign out other devices" elsewhere.
    // The sign-in page says so; the server does not tell which, so neither do we.
    const state: SignInState | undefined = me
      ? { signedOut: me.user.mustChangePassword ? 'temporary' : 'session' }
      : undefined;
    return <Navigate to={`/sign-in${next}`} replace state={state} />;
  }
  if (error || !me) {
    return (
      <TitlePage title="ZDUNO is not answering">
        <p className="text-ink-soft">{errorMessage(error)}</p>
        <button type="button" className="btn btn-secondary mt-6" onClick={() => void refetch()}>
          Try again
        </button>
      </TitlePage>
    );
  }
  if (me.user.mustChangePassword && !passwordPage) return <Navigate to="/set-password" replace />;
  if (!me.user.mustChangePassword && passwordPage) return <Navigate to="/quizzes" replace />;
  return <ThemePreview value={setPreview}>{children}</ThemePreview>;
}
