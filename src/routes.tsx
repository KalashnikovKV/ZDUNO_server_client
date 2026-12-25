import { Suspense, type ReactNode } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';
import { FocusOnNavigate } from './components/FocusOnNavigate';
import { RequireAuth } from './components/RequireAuth';
import { Shell } from './components/Shell';
import { AttemptPage } from './pages/AttemptPage';
import { AccountPage, ActivityPage, NewQuizPage, PresentPage, TeamPage, TemplatesPage } from './pages/lazy';
import { NotFoundPage } from './pages/NotFoundPage';
import { QuizPage } from './pages/QuizPage';
import { QuizzesPage } from './pages/QuizzesPage';
import { RouteError } from './pages/RouteError';
import { SetPasswordPage } from './pages/SetPasswordPage';
import { SignInPage } from './pages/SignInPage';
import { SignUpPage } from './pages/SignUpPage';

const page = (element: ReactNode) => (
  <Suspense fallback={<p className="text-graphite-soft">Loading…</p>}>{element}</Suspense>
);

const routeList: RouteObject[] = [
  { path: '/sign-in', element: <SignInPage /> },
  { path: '/sign-up', element: <SignUpPage /> },
  {
    path: '/set-password',
    element: (
      <RequireAuth passwordPage>
        <SetPasswordPage />
      </RequireAuth>
    ),
  },
  {
    path: '/quizzes/:id/present',
    element: (
      <RequireAuth>
        <Suspense
          fallback={<main className="grid min-h-dvh place-items-center text-graphite-soft">Loading…</main>}
        >
          <PresentPage />
        </Suspense>
      </RequireAuth>
    ),
  },
  {
    path: '/',
    element: (
      <RequireAuth>
        <Shell />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <Navigate to="/quizzes" replace /> },
      { path: 'quizzes', element: <QuizzesPage /> },
      { path: 'quizzes/new', element: page(<NewQuizPage />) },
      { path: 'quizzes/:id', element: <QuizPage /> },
      { path: 'quizzes/:id/sheets/:attemptId', element: <AttemptPage /> },
      { path: 'templates', element: page(<TemplatesPage />) },
      { path: 'team', element: page(<TeamPage />) },
      { path: 'activity', element: page(<ActivityPage />) },
      { path: 'account', element: page(<AccountPage />) },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

/**
 * Every page breaks into a calm page of our own, not the router's developer message. Focus moves to
 * the new page's heading after a navigation (FocusOnNavigate), unless the page already placed it.
 */
export const routes: RouteObject[] = [
  {
    element: <FocusOnNavigate />,
    errorElement: <RouteError />,
    children: routeList.map((route) => ({ ...route, errorElement: <RouteError /> })),
  },
];
