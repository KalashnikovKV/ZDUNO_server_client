import { lazy } from 'react';

// Pages most visits never open load on demand; the presenter screen also brings the QR encoder.
export const PresentPage = lazy(() => import('./PresentPage').then((m) => ({ default: m.PresentPage })));
export const NewQuizPage = lazy(() => import('./NewQuizPage').then((m) => ({ default: m.NewQuizPage })));
export const TemplatesPage = lazy(() =>
  import('./TemplatesPage').then((m) => ({ default: m.TemplatesPage })),
);
export const TeamPage = lazy(() => import('./TeamPage').then((m) => ({ default: m.TeamPage })));
export const AccountPage = lazy(() => import('./AccountPage').then((m) => ({ default: m.AccountPage })));
export const ActivityPage = lazy(() => import('./ActivityPage').then((m) => ({ default: m.ActivityPage })));
