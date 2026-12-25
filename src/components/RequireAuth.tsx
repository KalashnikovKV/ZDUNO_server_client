import { useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { errorMessage, errorStatus, useMeQuery, type Theme } from '../api/api';
import { ThemePreview, themeOf, useDocumentTheme } from '../lib/theme';
import { CenteredSheet } from './CenteredSheet';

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

  if (isLoading) return <CenteredSheet title="Opening ZDUNO…" busy />;
  if (errorStatus(error) === 401) {
    const next =
      location.pathname === '/' ? '' : `?next=${encodeURIComponent(location.pathname + location.search)}`;
    return <Navigate to={`/sign-in${next}`} replace />;
  }
  if (error || !me) {
    return (
      <CenteredSheet title="ZDUNO is not answering">
        <p className="text-graphite-soft">{errorMessage(error)}</p>
        <button type="button" className="btn btn-secondary mt-6" onClick={() => void refetch()}>
          Try again
        </button>
      </CenteredSheet>
    );
  }
  if (me.user.mustChangePassword && !passwordPage) return <Navigate to="/set-password" replace />;
  if (!me.user.mustChangePassword && passwordPage) return <Navigate to="/quizzes" replace />;
  return <ThemePreview value={setPreview}>{children}</ThemePreview>;
}
