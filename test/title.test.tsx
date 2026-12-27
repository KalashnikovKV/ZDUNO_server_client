import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { Profile, QuizDetail } from '../src/api/types';
import { useDocumentTitle } from '../src/lib/title';
import { routes } from '../src/routes';
import { makeStore } from '../src/store';
import { json, mockApi } from './api-mock';

const ME: Profile = {
  user: { id: 'u1', email: 'olga@acme.test', name: 'Olga', role: 'owner', mustChangePassword: false },
  company: { id: 'c1', name: 'Acme', theme: 'form', retentionDays: 365 },
  participantAppUrl: 'http://quiz.test',
};
const QUIZ_ID = '33333333-3333-4333-8333-333333333333';
const QUIZ: QuizDetail = {
  id: QUIZ_ID,
  title: 'Fire safety drill',
  description: '',
  status: 'published',
  accessCode: 'ABC123',
  timeLimitSeconds: 180,
  passPercent: null,
  feedback: 'instant',
  participantIdLabel: null,
  templateUnchanged: false,
  isTemplate: false,
  createdAt: '2026-12-24T10:00:00.000Z',
  updatedAt: '2026-12-24T10:00:00.000Z',
  publishedAt: '2026-12-24T10:00:00.000Z',
  closedAt: null,
  closesAt: null,
  attemptCount: 0,
  maxScore: 0,
  questions: [],
};

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Provider store={makeStore()}>
      <RouterProvider router={router} />
    </Provider>,
  );
}

describe('useDocumentTitle', () => {
  it('sets the title and puts the previous one back on unmount', () => {
    document.title = 'Before';
    const { unmount, rerender } = renderHook(({ t }) => useDocumentTitle(t), {
      initialProps: { t: 'One · ZDUNO' as string | undefined },
    });
    expect(document.title).toBe('One · ZDUNO');
    rerender({ t: 'Two · ZDUNO' });
    expect(document.title).toBe('Two · ZDUNO');
    rerender({ t: undefined });
    expect(document.title).toBe('Before');
    unmount();
    expect(document.title).toBe('Before');
  });
});

describe('tab titles', () => {
  it('names the sign-in screen', async () => {
    mockApi({
      'GET /api/auth/me': () =>
        json(401, { error: { code: 'unauthorized', message: 'Sign in to continue.' } }),
      'GET /api/auth/options': () => json(200, { allowSignup: true }),
    });
    renderAt('/sign-in');
    await screen.findByRole('button', { name: 'Sign in' });
    expect(document.title).toBe('Sign in · ZDUNO');
  });

  it('names the templates screen', async () => {
    mockApi({ 'GET /api/auth/me': () => json(200, ME), 'GET /api/templates': () => json(200, []) });
    renderAt('/templates');
    await waitFor(() => expect(document.title).toBe('Templates · ZDUNO'));
  });

  it('names the quiz and the projector screen with its code', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, QUIZ),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () =>
        json(404, { error: { code: 'not_found', message: 'Quiz not found.' } }),
    });
    renderAt(`/quizzes/${QUIZ_ID}/present`);
    await waitFor(() => expect(document.title).toBe('Code ABC123 · Fire safety drill · ZDUNO'));
  });
});

describe('focus after navigation', () => {
  it('moves focus to the main heading on a new page, not on the first load', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      'GET /api/templates': () => json(200, []),
      'GET /api/quizzes': () => json(200, []),
    });
    const router = createMemoryRouter(routes, { initialEntries: ['/templates'] });
    render(
      <Provider store={makeStore()}>
        <RouterProvider router={router} />
      </Provider>,
    );
    const first = await screen.findByRole('heading', { level: 1, name: 'Templates' });
    expect(first).not.toHaveFocus();
    await act(() => router.navigate('/quizzes'));
    const heading = await screen.findByRole('heading', { level: 1, name: 'Quizzes' });
    await waitFor(() => expect(heading).toHaveFocus());
  });
});
