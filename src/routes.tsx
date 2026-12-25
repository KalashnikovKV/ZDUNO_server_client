import { Navigate, type RouteObject } from 'react-router-dom';
import { FocusOnNavigate } from './components/FocusOnNavigate';
import { RequireAuth } from './components/RequireAuth';
import { Shell } from './components/Shell';
import { AccountPage } from './pages/AccountPage';
import { AttemptPage } from './pages/AttemptPage';
import { NewQuizPage } from './pages/NewQuizPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PresentPage } from './pages/PresentPage';
import { QuizPage } from './pages/QuizPage';
import { QuizzesPage } from './pages/QuizzesPage';
import { SetPasswordPage } from './pages/SetPasswordPage';
import { SignInPage } from './pages/SignInPage';
import { SignUpPage } from './pages/SignUpPage';
import { TeamPage } from './pages/TeamPage';
import { TemplatesPage } from './pages/TemplatesPage';

const pages: RouteObject[] = [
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
        <PresentPage />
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
      { path: 'quizzes/new', element: <NewQuizPage /> },
      { path: 'quizzes/:id', element: <QuizPage /> },
      { path: 'quizzes/:id/sheets/:attemptId', element: <AttemptPage /> },
      { path: 'templates', element: <TemplatesPage /> },
      { path: 'team', element: <TeamPage /> },
      { path: 'account', element: <AccountPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export const routes: RouteObject[] = [{ element: <FocusOnNavigate />, children: pages }];
