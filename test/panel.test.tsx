import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, type AttemptSheet, type Profile, type QuizDetail, type QuizResults } from '../src/api/api';
import { storedMode } from '../src/lib/mode';
import { routes } from '../src/routes';
import { makeStore } from '../src/store';
import { json, mockApi } from './api-mock';

const ME: Profile = {
  user: { id: 'u1', email: 'olga@acme.test', name: 'Olga', role: 'owner', mustChangePassword: false },
  company: { id: 'c1', name: 'Acme', theme: 'form', retentionDays: 365 },
  participantAppUrl: 'http://quiz.test',
};
const QUIZ_ID = '33333333-3333-4333-8333-333333333333';

function quiz(overrides: Partial<QuizDetail> = {}): QuizDetail {
  return {
    id: QUIZ_ID,
    title: 'Fire safety drill',
    description: '',
    status: 'draft',
    accessCode: null,
    timeLimitSeconds: 180,
    passPercent: null,
    isTemplate: false,
    createdAt: '2026-12-24T10:00:00.000Z',
    updatedAt: '2026-12-24T10:00:00.000Z',
    publishedAt: null,
    closedAt: null,
    attemptCount: 0,
    maxScore: 0,
    questions: [],
    ...overrides,
  };
}

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Provider store={makeStore()}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return router;
}

const unauthorized = () => json(401, { error: { code: 'unauthorized', message: 'Sign in to continue.' } });

describe('signing in', () => {
  it('sends a signed-out visitor to sign-in and back where they were going', async () => {
    let signedIn = false;
    const calls = mockApi({
      'GET /api/auth/me': () => (signedIn ? json(200, ME) : unauthorized()),
      'GET /api/auth/options': () => json(200, { allowSignup: true }),
      'POST /api/auth/login': () => {
        signedIn = true;
        return json(200, ME);
      },
      'GET /api/templates': () => json(200, []),
    });
    const router = renderAt('/templates');
    await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'));
    expect(router.state.location.search).toBe('?next=%2Ftemplates');
    expect(await screen.findByRole('link', { name: 'Create a company account' })).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Work email'), 'olga@acme.test');
    await userEvent.type(screen.getByLabelText('Password'), 'long enough password');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/templates'));
    const login = calls.find((c) => c.url.endsWith('/auth/login'))!;
    expect(await login.json()).toEqual({ email: 'olga@acme.test', password: 'long enough password' });
  });

  it('shows the server’s reason when sign-in fails', async () => {
    mockApi({
      'GET /api/auth/me': unauthorized,
      'GET /api/auth/options': () => json(200, { allowSignup: false }),
      'POST /api/auth/login': () =>
        json(401, {
          error: {
            code: 'unauthorized',
            message: 'Wrong email or password. After 5 failed attempts, sign-in pauses for 15 minutes.',
          },
        }),
    });
    renderAt('/sign-in');
    await userEvent.type(await screen.findByLabelText('Work email'), 'x@acme.test');
    await userEvent.type(screen.getByLabelText('Password'), 'nope nope nope');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Wrong email or password. After 5 failed attempts, sign-in pauses for 15 minutes.',
    );
    expect(screen.queryByRole('link', { name: 'Create a company account' })).not.toBeInTheDocument();
  });

  it('explains empty and malformed fields before sending anything', async () => {
    const calls = mockApi({
      'GET /api/auth/me': unauthorized,
      'GET /api/auth/options': () => json(200, { allowSignup: true }),
    });
    renderAt('/sign-in');
    const email = await screen.findByLabelText('Work email');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(email).toHaveFocus();
    expect(email).toHaveAccessibleDescription('Fill this in.');
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription('Fill this in.');

    await userEvent.type(email, 'olga@acme');
    expect(email).not.toHaveAttribute('aria-invalid');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(email).toHaveAccessibleDescription('Enter an email like name@company.com.');
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('shows the typed password on request', async () => {
    mockApi({
      'GET /api/auth/me': unauthorized,
      'GET /api/auth/options': () => json(200, { allowSignup: true }),
    });
    renderAt('/sign-in');
    const password = await screen.findByLabelText('Password');
    await userEvent.type(password, 'a long passphrase');
    expect(password).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(password).toHaveAttribute('type', 'password');
  });

  it('ties the server’s complaint to the field it is about', async () => {
    mockApi({
      'GET /api/auth/me': unauthorized,
      'GET /api/auth/options': () => json(200, { allowSignup: true }),
      'POST /api/auth/signup': () =>
        json(400, {
          error: {
            code: 'validation_error',
            message: 'Some fields are not filled in correctly.',
            details: [{ path: 'email', message: 'Enter an email like name@company.com.' }],
          },
        }),
    });
    renderAt('/sign-up');
    await userEvent.type(await screen.findByLabelText('Company name'), 'Acme');
    await userEvent.type(screen.getByLabelText('Your name'), 'Olga');
    // Passes the form's own check, not the server's: a one-letter domain ending.
    const email = screen.getByLabelText('Work email');
    await userEvent.type(email, 'olga@acme.t');
    const password = screen.getByLabelText('Password');
    expect(password).toHaveAccessibleDescription('At least 10 characters. A short sentence works well.');
    await userEvent.type(password, 'long enough password');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(email).toHaveAttribute('aria-invalid', 'true'));
    expect(email).toHaveAccessibleDescription('Enter an email like name@company.com.');
    expect(password).not.toHaveAttribute('aria-invalid');
  });

  it('keeps a teammate with a temporary password on the password page', async () => {
    mockApi({
      'GET /api/auth/me': () =>
        json(200, { ...ME, user: { ...ME.user, role: 'editor', mustChangePassword: true } }),
    });
    const router = renderAt('/quizzes');
    await waitFor(() => expect(router.state.location.pathname).toBe('/set-password'));
    expect(await screen.findByRole('heading', { name: 'Set your own password' })).toBeInTheDocument();
    expect(screen.getByLabelText('Temporary password')).toBeInTheDocument();
  });
});

describe('the quiz list', () => {
  it('shows each quiz with its code and people, and filters by status on the server', async () => {
    const summary = (over: Partial<QuizDetail>) => ({ ...quiz(over), questionCount: 5 });
    const calls = mockApi({
      'GET /api/auth/me': () => json(200, ME),
      'GET /api/quizzes': (request) =>
        new URL(request.url).searchParams.get('status') === 'closed'
          ? json(200, [])
          : json(200, [
              summary({
                status: 'published',
                accessCode: 'AB3X9K',
                attemptCount: 11,
                title: 'Fire safety drill',
              }),
              summary({ id: 'q2', title: 'GDPR basics', attemptCount: 1 }),
            ]),
    });
    renderAt('/quizzes');
    const table = await screen.findByRole('table', { name: 'Quizzes of your company' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('Fire safety drill');
    expect(rows[0]).toHaveTextContent('AB3X9K');
    // On a phone the participants column is hidden and the count sits under the title.
    expect(within(rows[0]!).getByText(', 11 participants')).toBeInTheDocument();
    expect(within(rows[1]!).getByText(', 1 participant')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Closed' }));
    expect(await screen.findByRole('heading', { name: 'No quizzes with this status' })).toBeInTheDocument();
    expect(calls.map((c) => new URL(c.url).search)).toContain('?status=closed');
  });
});

describe('finding a quiz in the list', () => {
  it('searches by title or code and keeps the search and filter in the address', async () => {
    const summary = (over: Partial<QuizDetail>) => ({ ...quiz(over), questionCount: 5 });
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      'GET /api/quizzes': (request) =>
        json(
          200,
          new URL(request.url).searchParams.get('status') === 'published'
            ? [summary({ status: 'published', accessCode: 'AB3X9K', title: 'Fire safety drill' })]
            : [
                summary({ status: 'published', accessCode: 'AB3X9K', title: 'Fire safety drill' }),
                summary({ id: 'q2', title: 'GDPR basics' }),
                summary({ id: 'q3', title: 'Friday trivia' }),
              ],
        ),
    });
    const router = renderAt('/quizzes');
    await screen.findByRole('table', { name: 'Quizzes of your company' });
    // The table is rebuilt when a search finds nothing on the way, so look it up each time.
    const titles = () =>
      within(screen.getByRole('table', { name: 'Quizzes of your company' }))
        .queryAllByRole('link')
        .map((link) => link.textContent);
    const search = screen.getByRole('searchbox', { name: 'Find a quiz' });

    await userEvent.type(search, 'fri');
    expect(titles()).toEqual(['Friday trivia']);
    expect(screen.getByText('1 quiz found.')).toBeInTheDocument();
    await userEvent.clear(search);
    await userEvent.type(search, 'ab3-x9');
    expect(titles()).toEqual(['Fire safety drill']);
    expect(router.state.location.search).toBe('?q=ab3-x9');

    await userEvent.clear(search);
    await userEvent.type(search, 'payroll');
    expect(await screen.findByRole('heading', { name: 'No quiz matches “payroll”' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear the search' }));
    expect(search).toHaveValue('');
    expect(search).toHaveFocus();
    expect(router.state.location.search).toBe('');

    // Coming back to the list restores both.
    await userEvent.click(screen.getByRole('radio', { name: 'Live' }));
    await userEvent.type(search, 'drill');
    expect(router.state.location.search).toBe('?status=published&q=drill');
  });

  it('follows a link or Back to another filter and search', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      'GET /api/quizzes': () => json(200, [{ ...quiz({ title: 'GDPR basics' }), questionCount: 1 }]),
    });
    const router = renderAt('/quizzes?status=draft&q=gdpr');
    const search = await screen.findByRole('searchbox', { name: 'Find a quiz' });
    await userEvent.click(screen.getByRole('link', { name: 'Quizzes' }));
    await waitFor(() => expect(search).toHaveValue(''));
    expect(screen.getByRole('radio', { name: 'All' })).toBeChecked();
    await act(() => router.navigate(-1));
    await waitFor(() => expect(search).toHaveValue('gdpr'));
    expect(screen.getByRole('radio', { name: 'Drafts' })).toBeChecked();
  });

  it('opens with the filter and search from the address', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      'GET /api/quizzes': () => json(200, [{ ...quiz({ title: 'GDPR basics' }), questionCount: 1 }]),
    });
    renderAt('/quizzes?status=draft&q=gdpr');
    expect(await screen.findByRole('link', { name: 'GDPR basics' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Drafts' })).toBeChecked();
    expect(screen.getByRole('searchbox', { name: 'Find a quiz' })).toHaveValue('gdpr');
  });
});

describe('editing a draft', () => {
  it('builds an answer key and saves it', async () => {
    let saved: unknown = null;
    const calls = mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, quiz()),
      [`PUT /api/quizzes/${QUIZ_ID}/questions`]: async (request) => {
        saved = await request.json();
        return json(200, quiz());
      },
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    expect(await screen.findByRole('heading', { name: 'No questions yet' })).toBeInTheDocument();
    // The title is an input, so a hidden h1 names the page; the logo link is named by what it shows.
    expect(screen.getByRole('heading', { level: 1, name: 'Draft: Fire safety drill' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^ZDUNO, ?Acme, all quizzes$/ })).toHaveAttribute(
      'href',
      '/quizzes',
    );
    expect(screen.getByText('Company').nextSibling).toHaveTextContent('Acme');

    await userEvent.click(screen.getByRole('button', { name: 'One answer' }));
    const question = screen.getByRole('listitem', { name: 'Question 1' });
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(within(question).getByRole('alert')).toHaveTextContent('Write the question.');
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);

    await userEvent.type(
      within(question).getByLabelText('Question 1'),
      'Safe extinguisher for electrical fires?',
    );
    await userEvent.type(within(question).getByLabelText('Option A'), 'Water');
    await userEvent.type(within(question).getByLabelText('Option B'), 'CO2');
    await userEvent.click(within(question).getByRole('button', { name: 'Remove option C' }));
    await userEvent.click(within(question).getByRole('button', { name: 'Option B is correct' }));
    expect(within(question).getByRole('button', { name: 'Option B is correct' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(saved).not.toBeNull());
    expect(saved).toEqual([
      {
        type: 'single',
        prompt: 'Safe extinguisher for electrical fires?',
        points: 1,
        options: [
          { text: 'Water', correct: false },
          { text: 'CO2', correct: true },
        ],
      },
    ]);
    expect(await screen.findByText('All changes are saved.')).toBeInTheDocument();
  });

  it('keeps focus with the question being moved, copied, added or deleted, and can undo a delete', async () => {
    const text = (prompt: string) => ({
      type: 'text' as const,
      prompt,
      points: 1,
      options: [],
      answers: ['x'],
    });
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () =>
        json(200, quiz({ questions: [text('Alpha?'), text('Beta?'), text('Gamma?')] })),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    const prompts = () =>
      screen.getAllByPlaceholderText('Write the question').map((p) => (p as HTMLTextAreaElement).value);
    await screen.findByRole('listitem', { name: 'Question 3' });

    await userEvent.click(screen.getByRole('button', { name: 'Move question 1 down' }));
    expect(prompts()).toEqual(['Beta?', 'Alpha?', 'Gamma?']);
    expect(screen.getByRole('button', { name: 'Move question 2 down' })).toHaveFocus();
    // The move is only seen; a screen reader hears where the question went.
    expect(screen.getByText('Question moved to position 2 of 3.')).toHaveAttribute('role', 'status');
    await userEvent.keyboard('{Enter}');
    expect(prompts()).toEqual(['Beta?', 'Gamma?', 'Alpha?']);
    // At the bottom Down is disabled, so focus stays on the question with its Up button.
    expect(screen.getByRole('button', { name: 'Move question 3 up' })).toHaveFocus();

    await userEvent.click(screen.getByRole('button', { name: 'Delete question 2' }));
    expect(prompts()).toEqual(['Beta?', 'Alpha?']);
    expect(screen.getByText('Question 2 deleted: “Gamma?”.')).toBeInTheDocument();
    // Focus waits on Undo, beside the report of the deletion: Enter brings the question back.
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(prompts()).toEqual(['Beta?', 'Gamma?', 'Alpha?']);
    expect(screen.getByRole('textbox', { name: 'Question 2' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Duplicate question 1' }));
    expect(prompts()).toEqual(['Beta?', 'Beta?', 'Gamma?', 'Alpha?']);
    expect(screen.getByRole('textbox', { name: 'Question 2' })).toHaveFocus();

    const add = screen.getByRole('group', { name: 'Add a question' });
    await userEvent.click(within(add).getByRole('button', { name: 'Typed answer' }));
    expect(screen.getByRole('textbox', { name: 'Question 5' })).toHaveFocus();
  });

  it('never goes past 100 questions by copying or undoing', async () => {
    const full = Array.from({ length: 100 }, (_, i) => ({
      type: 'text' as const,
      prompt: `Question ${i + 1}?`,
      points: 1,
      options: [],
      answers: ['x'],
    }));
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, quiz({ questions: full })),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    await screen.findByRole('listitem', { name: 'Question 100' });
    expect(screen.getByRole('button', { name: 'Duplicate question 1' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Delete question 1' }));
    expect(screen.getByRole('button', { name: 'Duplicate question 1' })).toBeEnabled();
    const add = screen.getByRole('group', { name: 'Add a question' });
    await userEvent.click(within(add).getByRole('button', { name: 'Typed answer' }));
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
    expect(screen.getByText(/the most it can hold: delete one to bring this back/)).toBeInTheDocument();
  });

  it('forgets the error of an earlier save once a later one works', async () => {
    let failTitle = true;
    let server = quiz({
      updatedAt: '2026-12-24T10:00:00.000Z',
      questions: [{ type: 'text', prompt: 'Number?', points: 1, options: [], answers: ['112'] }],
    });
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, server),
      [`PATCH /api/quizzes/${QUIZ_ID}`]: () =>
        failTitle
          ? json(500, {
              error: { code: 'internal_error', message: 'Something went wrong on our side. Try again.' },
            })
          : json(200, server),
      [`PUT /api/quizzes/${QUIZ_ID}/questions`]: () => {
        server = { ...server, updatedAt: '2026-12-24T10:05:00.000Z' };
        return json(200, server);
      },
      [`POST /api/quizzes/${QUIZ_ID}/publish`]: () =>
        json(412, {
          error: {
            code: 'draft_changed',
            message:
              'Someone else saved this draft after you opened it. Load their version, then make your changes again.',
          },
        }),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    const title = await screen.findByLabelText('Title');
    await userEvent.type(title, '!');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('Something went wrong on our side. Try again.')).toBeInTheDocument();

    // The title goes back as it was; only the question changes now, and that save works.
    failTitle = false;
    await userEvent.type(title, '{Backspace}');
    await userEvent.type(screen.getByRole('textbox', { name: 'Question 1' }), ' (three digits)');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await screen.findByText('All changes are saved.');
    expect(screen.queryByText('The server stumbled.')).not.toBeInTheDocument();

    // A conflict found by Publish is still shown as one.
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    const dialog = await screen.findByRole('dialog', { name: 'Publish this quiz?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Publish and get the code' }));
    expect(await screen.findByRole('button', { name: 'Load the other version' })).toBeInTheDocument();
  });

  it('points at the first unfinished question when publishing is blocked', async () => {
    const calls = mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, quiz()),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    await screen.findByRole('heading', { name: 'No questions yet' });
    const add = screen.getByRole('group', { name: 'Add a question' });

    await userEvent.click(within(add).getByRole('button', { name: 'One answer' }));
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));

    const first = screen.getByRole('listitem', { name: 'Question 1' });
    const problems = within(first).getByRole('alert');
    expect(problems).toHaveTextContent('Write the question.');
    expect(problems).toHaveFocus();
    expect(screen.getByText(/Finish 1 question first/)).toBeInTheDocument();
    // The office box beside the editor counts the unfinished question in red pen.
    const office = within(screen.getByRole('table', { name: 'For office use' })).getAllByRole('cell');
    expect(office.map((td) => td.textContent)).toEqual(['1', '1', '1']);
    expect(office[0]).toHaveAttribute('data-main');
    expect(office[2]).toHaveAttribute('data-flag');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(calls.some((c) => c.method !== 'GET')).toBe(false);

    // A question added after the refusal is not marked red before the next attempt.
    await userEvent.click(within(add).getByRole('button', { name: 'Typed answer' }));
    const second = screen.getByRole('listitem', { name: 'Question 2' });
    expect(within(second).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps Save and Publish at hand on a phone', async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    try {
      mockApi({
        'GET /api/auth/me': () => json(200, ME),
        [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, quiz()),
      });
      renderAt(`/quizzes/${QUIZ_ID}`);
      const sheet = await screen.findByRole('region', { name: 'Quiz editor' });
      expect(within(sheet).getByRole('button', { name: 'Save draft' })).toBeInTheDocument();
      expect(within(sheet).getByRole('button', { name: 'Publish' })).toBeInTheDocument();
      // An empty draft says why Publish is off.
      expect(within(sheet).getByRole('button', { name: 'Publish' })).toBeDisabled();
      expect(within(sheet).getByRole('button', { name: 'Publish' })).toHaveAccessibleDescription(
        'Add a question to publish.',
      );
      // The bar lets go of the bottom edge on short screens and while a field is being typed in.
      const bar = sheet.querySelector('[data-action-bar]');
      expect(bar).toHaveClass('sticky', '[@media(max-height:500px)]:static');
      expect(bar?.className).toContain('group-has-[textarea:focus,input:focus]/editor:static');
      const side = screen.getByRole('complementary', { name: 'Save and publish' });
      expect(within(side).queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument();
      expect(within(side).getByRole('button', { name: 'Delete draft' })).toBeInTheDocument();
    } finally {
      window.matchMedia = original;
    }
  });

  it('shows the server’s field errors next to the question', async () => {
    const draft = quiz({
      questions: [{ type: 'text', prompt: 'Symbol for gold?', points: 1, options: [], answers: ['Au'] }],
    });
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, draft),
      [`PUT /api/quizzes/${QUIZ_ID}/questions`]: () =>
        json(400, {
          error: {
            code: 'validation_error',
            message: 'Some fields are not filled in correctly.',
            details: [{ path: '0.answers', message: 'Accepted answers repeat each other.' }],
          },
        }),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    const question = await screen.findByRole('listitem', { name: 'Question 1' });
    await userEvent.type(within(question).getByLabelText('Question 1'), ' (two letters)');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await within(question).findByText('Accepted answers repeat each other.')).toBeInTheDocument();
  });

  it('sets a pass mark and shows the points it takes', async () => {
    let server = quiz({
      maxScore: 3,
      questions: [{ type: 'text', prompt: 'Number?', points: 3, options: [], answers: ['112'] }],
    });
    const calls = mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, server),
      [`PATCH /api/quizzes/${QUIZ_ID}`]: async (request) => {
        const body = (await request.json()) as { passPercent: number | null };
        server = { ...server, passPercent: body.passPercent, updatedAt: new Date().toISOString() };
        return json(200, server);
      },
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    const mark = await screen.findByRole('combobox', { name: 'Pass mark' });
    expect(mark).toHaveAccessibleDescription('No pass mark: participants see only their score.');
    await userEvent.selectOptions(mark, '80%');
    expect(mark).toHaveAccessibleDescription('Pass with 3 of 3 points.');
    await userEvent.selectOptions(mark, '50%');
    expect(mark).toHaveAccessibleDescription('Pass with 2 of 3 points.');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await screen.findByText('All changes are saved.');

    await userEvent.selectOptions(mark, 'None');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await screen.findByText('All changes are saved.');
    const bodies = await Promise.all(
      calls.filter((c) => c.method === 'PATCH').map((c) => c.clone().json() as Promise<object>),
    );
    expect(bodies.map((body) => (body as { passPercent: unknown }).passPercent)).toEqual([50, null]);
  });

  it('saves on top of the version it opened and offers a colleague’s newer one', async () => {
    let server = quiz({ updatedAt: '2026-12-24T10:00:00.000Z' });
    let stale = false;
    const calls = mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, server),
      [`PATCH /api/quizzes/${QUIZ_ID}`]: async (request) => {
        if (stale) {
          return json(412, {
            error: {
              code: 'draft_changed',
              message:
                'Someone else saved this draft after you opened it. Load their version, then make your changes again.',
            },
          });
        }
        const body = (await request.json()) as { title: string };
        server = { ...server, title: body.title, updatedAt: '2026-12-24T10:05:00.000Z' };
        return json(200, server);
      },
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    const title = await screen.findByLabelText('Title');
    await userEvent.type(title, ' 1');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await screen.findByText('All changes are saved.');
    await userEvent.type(title, '2');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await screen.findByText('All changes are saved.');
    const patches = calls.filter((c) => c.method === 'PATCH');
    expect(patches.map((c) => c.headers.get('if-match'))).toEqual([
      '"2026-12-24T10:00:00.000Z"',
      '"2026-12-24T10:05:00.000Z"',
    ]);

    // A colleague saves meanwhile.
    stale = true;
    server = { ...server, title: 'Their title', updatedAt: '2026-12-24T10:09:00.000Z' };
    await userEvent.type(title, '3');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText(/Someone else saved this draft/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Load the other version' }));
    await waitFor(() => expect(screen.getByLabelText('Title')).toHaveValue('Their title'));
    expect(screen.getByText('All changes are saved.')).toBeInTheDocument();
  });

  it('does not publish over a colleague’s newer version', async () => {
    let server = quiz({
      updatedAt: '2026-12-24T10:00:00.000Z',
      maxScore: 1,
      questions: [{ type: 'text', prompt: 'Number?', points: 1, options: [], answers: ['112'] }],
    });
    const calls = mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, server),
      [`POST /api/quizzes/${QUIZ_ID}/publish`]: () =>
        json(412, {
          error: {
            code: 'draft_changed',
            message:
              'Someone else saved this draft after you opened it. Load their version, then make your changes again.',
          },
        }),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    await screen.findByRole('listitem', { name: 'Question 1' });
    // A colleague saves while this tab still shows the old draft.
    server = { ...server, title: 'Their title', updatedAt: '2026-12-24T10:09:00.000Z' };

    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    const dialog = await screen.findByRole('dialog', { name: 'Publish this quiz?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Publish and get the code' }));
    expect(await screen.findByText(/Someone else saved this draft/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const publish = calls.find((c) => c.method === 'POST');
    expect(publish?.headers.get('if-match')).toBe('"2026-12-24T10:00:00.000Z"');

    await userEvent.click(screen.getByRole('button', { name: 'Load the other version' }));
    await waitFor(() => expect(screen.getByLabelText('Title')).toHaveValue('Their title'));
    expect(screen.queryByText(/Someone else saved this draft/)).not.toBeInTheDocument();
  });

  it('keeps a server complaint with its question when the list changes', async () => {
    const text = (prompt: string) => ({
      type: 'text' as const,
      prompt,
      points: 1,
      options: [],
      answers: ['x'],
    });
    const draft = quiz({ questions: [text('First?'), text('Second?')] });
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, draft),
      [`PUT /api/quizzes/${QUIZ_ID}/questions`]: () =>
        json(400, {
          error: {
            code: 'validation_error',
            message: 'Some fields are not filled in correctly.',
            details: [{ path: '1.answers', message: 'Add at least one accepted answer.' }],
          },
        }),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    const first = await screen.findByRole('listitem', { name: 'Question 1' });
    await userEvent.type(within(first).getByLabelText('Question 1'), ' really');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await screen.findByText('Add at least one accepted answer.');

    await userEvent.click(screen.getByRole('button', { name: 'Delete question 1' }));
    const only = screen.getByRole('listitem', { name: 'Question 1' });
    expect(within(only).getByLabelText('Question 1')).toHaveValue('Second?');
    expect(within(only).getByText('Add at least one accepted answer.')).toBeInTheDocument();
  });

  it('says what is wrong with the title when the server refuses it', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, quiz()),
      [`PATCH /api/quizzes/${QUIZ_ID}`]: () =>
        json(400, {
          error: {
            code: 'validation_error',
            message: 'Some fields are not filled in correctly.',
            details: [{ path: 'title', message: 'Line breaks and control characters are not allowed.' }],
          },
        }),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    await userEvent.type(await screen.findByLabelText('Title'), ' 2027');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(
      await screen.findByText('Title: Line breaks and control characters are not allowed.'),
    ).toBeInTheDocument();
    expect(screen.getByText('You have unsaved changes.')).toBeInTheDocument();
  });

  it('keeps the edits guarded when deleting the draft fails', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, quiz()),
      [`DELETE /api/quizzes/${QUIZ_ID}`]: () =>
        json(403, {
          error: { code: 'forbidden', message: 'Only the company owner can delete a quiz that has results.' },
        }),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    await userEvent.type(await screen.findByLabelText('Title'), ' 2027');
    await userEvent.click(screen.getByRole('button', { name: 'Delete draft' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete this draft?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete draft' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Only the company owner');
    expect(screen.getByText('You have unsaved changes.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeEnabled();
  });

  it('lets a deleted draft go without asking about unsaved edits', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, quiz()),
      [`DELETE /api/quizzes/${QUIZ_ID}`]: () => new Response(null, { status: 204 }),
      'GET /api/quizzes': () => json(200, []),
    });
    const router = renderAt(`/quizzes/${QUIZ_ID}`);
    await userEvent.type(await screen.findByLabelText('Title'), ' 2027');
    await userEvent.click(screen.getByRole('button', { name: 'Delete draft' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete this draft?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete draft' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/quizzes'));
    expect(screen.queryByRole('dialog', { name: 'Leave without saving?' })).not.toBeInTheDocument();
  });
});

function liveResults(): QuizResults {
  return {
    quiz: {
      id: QUIZ_ID,
      title: 'Fire safety drill',
      status: 'published',
      accessCode: 'AB3X9K',
      timeLimitSeconds: 180,
      passPercent: null,
      maxScore: 2,
    },
    summary: {
      participants: 2,
      finished: 1,
      inProgress: 1,
      averagePercent: 100,
      bestScore: 2,
      passed: null,
    },
    questions: [
      {
        id: 'q1',
        position: 1,
        type: 'single',
        prompt: 'Exit?',
        answered: 2,
        correct: 1,
        correctPercent: 50,
        options: [
          { text: 'The stairs', correct: true, chosen: 1 },
          { text: 'The lift', correct: false, chosen: 1 },
        ],
        typed: [],
        typedNotShown: 0,
      },
      {
        id: 'q2',
        position: 2,
        type: 'text',
        prompt: 'Number?',
        answered: 3,
        correct: 2,
        correctPercent: 67,
        options: [],
        typed: [
          { text: '112', correct: true, count: 2 },
          { text: '911', correct: false, count: 1 },
        ],
        typedNotShown: 4,
      },
    ],
    attempts: [
      {
        id: 'a1',
        rank: 1,
        participantName: 'Bea',
        startedAt: '',
        finishedAt: '',
        inProgress: false,
        endedBy: 'handed_in',
        durationSeconds: 41,
        score: 2,
        maxScore: 2,
        correctCount: 2,
        answeredCount: 2,
        passed: null,
        marks: [true, true],
      },
      {
        id: 'a2',
        rank: 2,
        participantName: 'Pat',
        startedAt: '',
        finishedAt: null,
        inProgress: true,
        endedBy: null,
        durationSeconds: 12,
        score: 0,
        maxScore: 2,
        correctCount: 0,
        answeredCount: 1,
        passed: null,
        marks: [false, null],
      },
    ],
  };
}

const liveQuiz = () =>
  quiz({
    status: 'published',
    accessCode: 'AB3X9K',
    publishedAt: '2026-12-24T10:00:00.000Z',
    maxScore: 2,
    attemptCount: 2,
  });

describe('a live quiz', () => {
  it('shows the code, the link and ranked results', async () => {
    const results = liveResults();
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () =>
        json(
          200,
          quiz({
            status: 'published',
            accessCode: 'AB3X9K',
            publishedAt: '2026-12-24T10:00:00.000Z',
            maxScore: 2,
          }),
        ),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, results),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    expect(await screen.findByRole('img', { name: 'Code A B 3 X 9 K' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'quiz.test/q/AB3X9K' })).toHaveAttribute(
      'href',
      'http://quiz.test/q/AB3X9K',
    );
    // Dark modules on a light ground whatever the mode: cameras do not read inverted codes.
    const qr = screen.getByRole('img', { name: 'QR code for quiz.test/q/AB3X9K' });
    expect(qr.querySelector('rect')).toHaveAttribute('fill', '#fbfcf9');
    expect(qr.querySelector('path')).toHaveAttribute('fill', '#1d1f23');

    const table = await screen.findByRole('table', { name: /ranked/ });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((row) => within(row).getByRole('link').getAttribute('href'))).toEqual([
      `/quizzes/${QUIZ_ID}/sheets/a1`,
      `/quizzes/${QUIZ_ID}/sheets/a2`,
    ]);
    expect(within(rows[0]!).getByRole('link', { name: 'Open Bea’s sheet' })).toBeInTheDocument();
    // On a phone the status column is hidden; each name carries its status underneath.
    const nameCell = (row: HTMLElement) => within(row).getByRole('link').closest('td')!;
    expect(within(nameCell(rows[0]!)).getByText('Handed in')).toHaveClass('sm:hidden');
    expect(within(nameCell(rows[1]!)).getByText('Answering')).toHaveClass('sm:hidden');
    expect(within(rows[1]!).getByRole('img', { name: '0 correct, 1 wrong, 1 blank' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '50% correct of 2 answers' })).toBeInTheDocument();
    expect(screen.getByText('50% correct, 1 of 2')).toBeInTheDocument();
    // The timing mark in the first cell is filled once a sheet is handed in, tinted while answering.
    const mark = (row: HTMLElement) => within(row).getAllByRole('cell')[0]!.querySelector('.timing-mark');
    expect(mark(rows[0]!)).toHaveAttribute('data-filled');
    expect(mark(rows[1]!)).not.toHaveAttribute('data-filled');
    // The totals sit in a "For office use" box: each figure under its printed label, the average first.
    const office = screen.getByRole('table', { name: 'For office use' });
    expect(
      within(office)
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Average', 'Joined', 'Handed in', 'Best score']);
    const figures = within(office).getAllByRole('cell');
    expect(figures.map((td) => td.textContent)).toEqual(['100%', '2', '1', '2 of 2']);
    expect(figures[0]).toHaveAttribute('data-main');
    expect(screen.getByRole('button', { name: 'Download CSV' })).toBeEnabled();

    // Three dialogs live on this page; each is named by its own title.
    await userEvent.click(screen.getByRole('button', { name: 'Close quiz' }));
    expect(screen.getByRole('dialog', { name: 'Close this quiz?' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete quiz' }));
    expect(screen.getByRole('dialog', { name: 'Delete this quiz and its results?' })).toBeInTheDocument();
  });
});

function beaSheet(): AttemptSheet {
  const bea = liveResults().attempts[0]!;
  return {
    quiz: { id: QUIZ_ID, title: 'Fire safety drill', status: 'published' },
    attempt: bea,
    questions: [
      {
        id: 'q1',
        position: 1,
        type: 'single',
        prompt: 'Exit?',
        points: 1,
        options: [
          { text: 'The stairs', correct: true, chosen: false },
          { text: 'The lift', correct: false, chosen: true },
        ],
        accepted: [],
        typed: null,
        mark: false,
        pointsAwarded: 0,
      },
      {
        id: 'q2',
        position: 2,
        type: 'text',
        prompt: 'Number?',
        points: 2,
        options: [],
        accepted: ['112', '1-1-2'],
        typed: '112',
        mark: true,
        pointsAwarded: 2,
      },
      {
        id: 'q3',
        position: 3,
        type: 'multiple',
        prompt: 'Never block?',
        points: 1,
        options: [{ text: 'Fire doors', correct: true, chosen: false }],
        accepted: [],
        typed: null,
        mark: null,
        pointsAwarded: 0,
      },
    ],
  };
}

describe('downloading the CSV', () => {
  const page = (csv: () => Response) => {
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, liveQuiz()),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, liveResults()),
      [`GET /api/quizzes/${QUIZ_ID}/results.csv`]: csv,
    });
    const saved: { name: string; blob: Blob }[] = [];
    const blobs = new Map<string, Blob>();
    vi.stubGlobal(
      'URL',
      Object.assign(class extends URL {}, {
        createObjectURL: (blob: Blob) => {
          const url = `blob:test/${blobs.size}`;
          blobs.set(url, blob);
          return url;
        },
        revokeObjectURL: () => undefined,
      }),
    );
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved.push({ name: this.download, blob: blobs.get(this.getAttribute('href') ?? '')! });
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    return saved;
  };

  afterEach(() => vi.restoreAllMocks());

  it('saves the file under the server’s name, with the byte order mark Excel needs', async () => {
    const saved = page(
      () =>
        new Response('\uFEFFName,Score\r\nBea,2\r\n', {
          status: 200,
          headers: {
            'content-type': 'text/csv; charset=utf-8',
            'content-disposition': 'attachment; filename="zduno-results-AB3X9K.csv"',
          },
        }),
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Download CSV' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]!.name).toBe('zduno-results-AB3X9K.csv');
    const bytes = new Uint8Array(await saved[0]!.blob.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder().decode(bytes)).toBe('Name,Score\r\nBea,2\r\n');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says how long to wait when the server allows no more downloads this minute', async () => {
    const saved = page(() =>
      json(429, {
        error: { code: 'too_many_requests', message: 'Too many requests. Try again in 1 minute.' },
      }),
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Download CSV' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The CSV can be downloaded 10 times a minute. Wait a minute, then download it again.',
    );
    expect(saved).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Download CSV' })).toBeEnabled();
  });
});

describe('one participant’s sheet', () => {
  it('opens from the results and shows each answer beside the key', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, liveQuiz()),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, liveResults()),
      [`GET /api/quizzes/${QUIZ_ID}/attempts/a1`]: () => json(200, beaSheet()),
    });
    const router = renderAt(`/quizzes/${QUIZ_ID}`);
    await userEvent.click(await screen.findByRole('link', { name: 'Open Bea’s sheet' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Bea’s sheet' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/quizzes/${QUIZ_ID}/sheets/a1`);
    expect(screen.getByText(/Fire safety drill · handed in after 41 s/)).toBeInTheDocument();
    expect(screen.getByText('2 of 2')).toBeInTheDocument();
    // "Correct", the word the results use for a right answer.
    const figures = screen.getByText('Score', { selector: 'dt' }).closest('dl')!;
    expect(
      within(figures)
        .getAllByRole('term')
        .map((term) => term.textContent),
    ).toEqual(['Score', 'Correct', 'Place']);

    // The questions themselves, not the option lists inside them.
    const [first, second, third] = [
      ...screen.getByRole('list', { name: 'Answers' }).children,
    ] as HTMLElement[];
    expect(within(first!).getByText('Wrong, 0 points')).toBeInTheDocument();
    expect(within(first!).getByText(/The stairs/).textContent).toBe('The stairs, correct answer');
    expect(within(first!).getByText(/The lift/).textContent).toBe('The lift, marked');
    expect(within(second!).getByText('Correct, 2 points')).toBeInTheDocument();
    expect(within(second!).getByText('112')).toBeInTheDocument();
    expect(within(second!).getByText('112 / 1-1-2')).toBeInTheDocument();
    expect(within(third!).getByText('No answer')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('link', { name: 'Back to results' }));
    expect(router.state.location.pathname).toBe(`/quizzes/${QUIZ_ID}`);
  });

  it('is checked like a paper test: numbers in the margin, pen marks hidden, meaning in text', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}/attempts/a1`]: () => json(200, beaSheet()),
    });
    renderAt(`/quizzes/${QUIZ_ID}/sheets/a1`);
    const list = await screen.findByRole('list', { name: 'Answers' });
    const [first, second, third] = [...list.children] as HTMLElement[];

    // Printed numbers "01." behind the margin rule; a screen reader hears "Question 1".
    expect(list.parentElement).toHaveClass('sheet-gutter');
    expect(within(first!).getByText('01.')).toHaveAttribute('aria-hidden', 'true');
    expect(within(first!).getByText('Question 1')).toHaveClass('sr-only');
    expect(within(third!).getByText('03.')).toBeInTheDocument();

    // Every pen mark is decorative: no image roles, the verdict is text.
    expect(within(list).queryAllByRole('img')).toHaveLength(0);
    for (const svg of list.querySelectorAll('svg')) expect(svg).toHaveAttribute('aria-hidden', 'true');

    // A tick or cross in each margin; a bracket only beside the wrong answer.
    for (const row of [first!, second!, third!])
      expect(row.querySelectorAll(':scope > div:first-child svg')).toHaveLength(1);
    expect(first!.querySelectorAll('[data-mark="bracket"]')).toHaveLength(1);
    expect(second!.querySelector('[data-mark="bracket"]')).toBeNull();
    expect(third!.querySelector('[data-mark="bracket"]')).toBeNull();

    // The key is underlined in pen, the participant's wrong choice is not.
    expect(
      within(first!)
        .getByText(/The stairs/)
        .querySelector('[data-mark="underline"]'),
    ).not.toBeNull();
    expect(
      within(first!)
        .getByText(/The lift/)
        .querySelector('[data-mark="underline"]'),
    ).toBeNull();
    expect(within(second!).getByText('112 / 1-1-2').querySelector('[data-mark="underline"]')).not.toBeNull();

    // The grader's sign-off with the total at the foot of the sheet.
    const signOff = list.parentElement!.querySelector('footer')!;
    expect(within(signOff).getByText(/^Total: 2 of 2 points/)).toHaveClass('sr-only');
    expect(within(signOff).getByText('2/2')).toHaveAttribute('aria-hidden', 'true');
    expect(within(signOff).getByText('Total, checked against the key')).toBeInTheDocument();
  });

  it('says when the time ran out or the quiz closed, as the server recorded it', async () => {
    const results = liveResults();
    results.attempts[0] = { ...results.attempts[0]!, endedBy: 'time_up' };
    const sheet = beaSheet();
    sheet.attempt = { ...sheet.attempt, endedBy: 'closed' };
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, liveQuiz()),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, results),
      [`GET /api/quizzes/${QUIZ_ID}/attempts/a1`]: () => json(200, sheet),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    const bea = (await screen.findByRole('link', { name: 'Open Bea’s sheet' })).closest('tr')!;
    // Once in the status column, once under the name for phones (where that column is hidden).
    expect(within(bea).getAllByText('Time is up')).toHaveLength(2);
    await userEvent.click(within(bea).getByRole('link', { name: 'Open Bea’s sheet' }));
    expect(await screen.findByText(/Fire safety drill · quiz closed after 41 s/)).toBeInTheDocument();
  });

  it('does not grade a sheet that is still being answered', async () => {
    const sheet = beaSheet();
    sheet.attempt = { ...sheet.attempt, inProgress: true, finishedAt: null, endedBy: null };
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}/attempts/a1`]: () => json(200, sheet),
    });
    renderAt(`/quizzes/${QUIZ_ID}/sheets/a1`);
    expect(await screen.findByText(/still answering, 41 s so far/)).toBeInTheDocument();
    expect(screen.getByText('Not answered yet')).toBeInTheDocument();
    expect(screen.queryByText('No answer')).not.toBeInTheDocument();
    // Answers already marked keep their grade; the sheet is not signed off yet.
    expect(screen.getByText('Wrong, 0 points')).toBeInTheDocument();
    expect(screen.getByText(/Not checked yet/)).toBeInTheDocument();
    expect(screen.queryByText(/^Total:/)).not.toBeInTheDocument();
  });

  it('says so when the sheet is gone', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}/attempts/${QUIZ_ID}`]: () =>
        json(404, { error: { code: 'not_found', message: 'This answer sheet is not in the quiz.' } }),
    });
    renderAt(`/quizzes/${QUIZ_ID}/sheets/${QUIZ_ID}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Sheet not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to results' })).toHaveAttribute(
      'href',
      `/quizzes/${QUIZ_ID}`,
    );
  });
});

describe('what people answered', () => {
  it('opens per question: options with the key, typed answers with their grade', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, liveQuiz()),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, liveResults()),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    const [first, second] = await screen.findAllByText('What people answered');
    const options = first!.closest('details')!;
    expect(options).not.toHaveAttribute('open');
    await userEvent.click(first!);
    expect(options).toHaveAttribute('open');
    expect(within(options).getByText('2 sheets answered this question.')).toBeInTheDocument();
    expect(
      within(options)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['AThe stairs (correct): 1 of 21', 'BThe lift: 1 of 21']);

    await userEvent.click(second!);
    const typed = second!.closest('details')!;
    expect(
      within(typed)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['112 (accepted): 2 of 32', '911 (not accepted): 1 of 31']);
    expect(within(typed).getByText('Plus 4 rarer answers, in the CSV.')).toBeInTheDocument();
    expect(within(typed).getByText(/Should one of these count\?/)).toBeInTheDocument();
  });

  it('stays out of the way for a question nobody answered yet', async () => {
    const results = liveResults();
    results.questions = results.questions.map((question) => ({
      ...question,
      answered: 0,
      correct: 0,
      correctPercent: null,
    }));
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, liveQuiz()),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, results),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    // One sentence for the whole section, not a "no answers" bar per question.
    expect(await screen.findByText(/^No answers yet\. Each question’s share/)).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'No answers yet' })).not.toBeInTheDocument();
    expect(screen.queryByText('What people answered')).not.toBeInTheDocument();
  });
});

describe('the presenter screen', () => {
  afterEach(() => {
    Reflect.deleteProperty(document, 'fullscreenEnabled');
    Reflect.deleteProperty(document, 'fullscreenElement');
    Reflect.deleteProperty(document.documentElement, 'requestFullscreen');
  });

  it('fills the screen on request', async () => {
    const request = vi.fn(() => Promise.resolve());
    Object.defineProperty(document, 'fullscreenEnabled', { value: true, configurable: true });
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      value: request,
      configurable: true,
    });
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, liveQuiz()),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, liveResults()),
    });
    renderAt(`/quizzes/${QUIZ_ID}/present`);
    await userEvent.click(await screen.findByRole('button', { name: 'Enter full screen' }));
    expect(request).toHaveBeenCalledOnce();
    Object.defineProperty(document, 'fullscreenElement', {
      value: document.documentElement,
      configurable: true,
    });
    act(() => {
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    expect(screen.getByRole('button', { name: 'Exit full screen' })).toBeInTheDocument();
  });

  it('places only handed-in sheets, starting at 1', async () => {
    const results = liveResults();
    // Pat is still answering but leads; the projector shows only finished sheets.
    results.attempts = [
      { ...results.attempts[1]!, rank: 1, score: 2 },
      { ...results.attempts[0]!, rank: 2, score: 1 },
    ];
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, liveQuiz()),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, results),
    });
    renderAt(`/quizzes/${QUIZ_ID}/present`);
    const top = await screen.findByRole('table', { name: 'Top scores' });
    expect(
      within(top)
        .getAllByRole('row')
        .slice(1)
        .map((row) => row.textContent),
    ).toEqual(['1Bea1/2']);
    expect(screen.getByRole('status')).toHaveTextContent('2 people joined');
  });

  it('stops showing the code once the quiz is closed elsewhere', async () => {
    const results = liveResults();
    results.quiz.status = 'closed';
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, liveQuiz()),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, results),
    });
    renderAt(`/quizzes/${QUIZ_ID}/present`);
    expect(await screen.findByText('This quiz is closed.')).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Code /)).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /QR code/ })).not.toBeInTheDocument();
  });
});

describe('removing a sheet from the results', () => {
  it('lets the owner remove a test run after confirming', async () => {
    let results = liveResults();
    const calls = mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, liveQuiz()),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, results),
      [`DELETE /api/quizzes/${QUIZ_ID}/attempts/a2`]: () => {
        results = { ...results, attempts: results.attempts.filter((a) => a.id !== 'a2') };
        return new Response(null, { status: 204 });
      },
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Remove Pat’s sheet' }));

    // Each dialog on the page is named by its own title, not by the first one found.
    const dialog = screen.getByRole('dialog', { name: 'Remove Pat’s sheet?' });
    expect(dialog).toHaveTextContent('They are still answering');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove sheet' }));

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Remove Pat’s sheet' })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('button', { name: 'Remove Bea’s sheet' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'DELETE').map((c) => new URL(c.url).pathname)).toEqual([
      `/api/quizzes/${QUIZ_ID}/attempts/a2`,
    ]);
  });

  it('shows who passed when the quiz has a pass mark', async () => {
    const results = liveResults();
    results.quiz.passPercent = 80;
    results.summary.passed = 1;
    results.attempts[0] = { ...results.attempts[0]!, passed: true };
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, { ...liveQuiz(), passPercent: 80 }),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, results),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    expect(await screen.findByText('Passed (80%)')).toBeInTheDocument();
    expect(screen.getByText('1 of 1')).toBeInTheDocument();
    expect(screen.getByText(/pass with 2 points \(80%\)/)).toBeInTheDocument();
    const rows = within(screen.getByRole('table', { name: /ranked/ }))
      .getAllByRole('row')
      .slice(1);
    expect(within(rows[0]!).getByText('passed')).toBeInTheDocument();
    // Still answering: no verdict yet.
    expect(within(rows[1]!).queryByText(/passed/)).not.toBeInTheDocument();
  });

  it('keeps the last results on screen when a refresh fails', async () => {
    let failing = false;
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, liveQuiz()),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () =>
        failing
          ? json(500, {
              error: { code: 'internal_error', message: 'Something went wrong on our side. Try again.' },
            })
          : json(200, liveResults()),
      [`DELETE /api/quizzes/${QUIZ_ID}/attempts/a2`]: () => {
        failing = true;
        return new Response(null, { status: 204 });
      },
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Remove Pat’s sheet' }));
    const dialog = screen.getByRole('dialog', { name: 'Remove Pat’s sheet?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove sheet' }));

    expect(await screen.findByText(/Could not refresh the results/)).toBeInTheDocument();
    expect(screen.getByRole('table', { name: /ranked/ })).toBeInTheDocument();
    expect(screen.getByText('Question by question')).toBeInTheDocument();
  });

  it('offers nothing to remove to an editor', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, { ...ME, user: { ...ME.user, role: 'editor' } }),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, liveQuiz()),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, liveResults()),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    expect(await screen.findByRole('table', { name: /ranked/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /sheet$/ })).not.toBeInTheDocument();
  });

  it('shows blank rows to the eye and a calm line to everyone when nobody has joined', async () => {
    const results = liveResults();
    results.attempts = [];
    results.summary = {
      participants: 0,
      finished: 0,
      inProgress: 0,
      averagePercent: null,
      bestScore: null,
      passed: null,
    };
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, liveQuiz()),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, results),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    const line = await screen.findByText(/No sheets yet\. Share the code/);
    expect(screen.queryByRole('table', { name: /ranked/ })).not.toBeInTheDocument();
    const ghosts = line.parentElement!.querySelector('.ghost-rows');
    expect(ghosts).toHaveAttribute('aria-hidden', 'true');
    expect(ghosts!.children).toHaveLength(3);
    const office = within(screen.getByRole('table', { name: 'For office use' })).getAllByRole('cell');
    expect(office.map((td) => td.textContent)).toEqual(['—', '0', '0', '—']);
  });
});

describe('a new account in a used tab', () => {
  it('drops what was cached for the previous company', async () => {
    mockApi({
      'POST /api/auth/signup': () =>
        json(201, { ...ME, company: { id: 'c2', name: 'Beta', theme: 'form', retentionDays: 365 } }),
    });
    const store = makeStore();
    await store.dispatch(
      api.util.upsertQueryData('quizzes', undefined, [
        { ...quiz({ title: 'Acme secrets' }), questionCount: 3 },
      ]),
    );
    expect(JSON.stringify(store.getState())).toContain('Acme secrets');

    await store.dispatch(
      api.endpoints.signUp.initiate({
        companyName: 'Beta',
        name: 'Bo',
        email: 'bo@beta.test',
        password: 'x'.repeat(12),
      }),
    );
    await waitFor(() => expect(JSON.stringify(store.getState())).not.toContain('Acme secrets'));
    expect(api.endpoints.me.select()(store.getState()).data?.company.name).toBe('Beta');
  });
});

describe('templates', () => {
  it('lists templates as sections right under the page title', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      'GET /api/templates': () =>
        json(200, [
          {
            id: 'builtin:fire',
            source: 'builtin',
            title: 'Fire safety',
            description: '',
            timeLimitSeconds: 180,
            questionCount: 5,
            createdAt: null,
          },
          {
            id: 't2',
            source: 'company',
            title: 'Our onboarding',
            description: '',
            timeLimitSeconds: 300,
            questionCount: 8,
            createdAt: '',
          },
        ]),
    });
    renderAt('/templates');
    expect(await screen.findByRole('heading', { level: 2, name: 'Fire safety' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Our onboarding' })).toBeInTheDocument();
    expect(screen.getByText(/Saved by your team/)).toBeInTheDocument();
  });
});

describe('the account page', () => {
  it('signs out the other devices and keeps this one', async () => {
    let others = 2;
    const calls = mockApi({
      'GET /api/auth/me': () => json(200, ME),
      'GET /api/auth/sessions': () => json(200, { otherDevices: others }),
      'DELETE /api/auth/sessions/others': () => {
        const signedOut = others;
        others = 0;
        return json(200, { signedOut });
      },
    });
    renderAt('/account');
    expect(await screen.findByText(/also signed in on 2 other devices/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sign out other devices' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Signed out on 2 devices.');
    expect(await screen.findByText('You are signed in only on this device.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign out other devices' })).not.toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'DELETE')).toHaveLength(1);
  });

  it('asks again for the device count after a password change', async () => {
    const calls = mockApi({
      'GET /api/auth/me': () => json(200, ME),
      'GET /api/auth/sessions': () => json(200, { otherDevices: 1 }),
      'POST /api/auth/password': () => new Response(null, { status: 204 }),
    });
    renderAt('/account');
    await screen.findByText(/also signed in on 1 other device\./);
    await userEvent.type(screen.getByLabelText('Current password'), 'long enough password');
    await userEvent.type(screen.getByLabelText('New password'), 'another long password');
    await userEvent.type(screen.getByLabelText('New password again'), 'another long password');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    await waitFor(() =>
      expect(calls.filter((c) => new URL(c.url).pathname === '/api/auth/sessions')).toHaveLength(2),
    );
  });

  it('explains an empty company name instead of sending it', async () => {
    const calls = mockApi({
      'GET /api/auth/me': () => json(200, ME),
      'GET /api/auth/sessions': () => json(200, { otherDevices: 0 }),
    });
    renderAt('/account');
    await userEvent.clear(await screen.findByLabelText('Company name'));
    await userEvent.click(screen.getByRole('button', { name: 'Save name' }));
    expect(screen.getByLabelText('Company name')).toHaveAccessibleDescription('Fill this in.');
    expect(screen.getByLabelText('Company name')).toHaveFocus();
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);
  });
});

describe('how long answer sheets are kept', () => {
  const account = (patch: (body: { retentionDays?: number }) => Response) => {
    let company = ME.company;
    const calls = mockApi({
      'GET /api/auth/me': () => json(200, { ...ME, company }),
      'GET /api/auth/sessions': () => json(200, { otherDevices: 0 }),
      'PATCH /api/company': async (request) => {
        const body = (await request.json()) as { retentionDays?: number };
        const response = patch(body);
        if (response.ok) company = { ...company, ...body };
        return response;
      },
    });
    renderAt('/account');
    return calls;
  };
  const patches = (calls: Request[]) => calls.filter((c) => c.method === 'PATCH');

  it('says what is deleted and when, and saves a longer period', async () => {
    const calls = account((body) => json(200, { ...ME.company, ...body }));
    const days = await screen.findByLabelText('Keep sheets for, in days');
    expect(days).toHaveValue(365);
    expect(days).toHaveAccessibleDescription('From 30 days to 10 years (3650 days). 365 days is 1 year.');
    const section = screen.getByRole('region', { name: 'Answer sheets' });
    expect(section).toHaveTextContent(/ZDUNO deletes its answer sheets: participants’ names, their answers/);
    expect(section).toHaveTextContent(/The quiz itself, with its questions and key, stays/);
    expect(section).toHaveTextContent(/The clean-up runs every 6 hours/);
    expect(screen.getByRole('button', { name: 'Save period' })).toBeDisabled();

    await userEvent.clear(days);
    await userEvent.type(days, '730');
    expect(days).toHaveAccessibleDescription('From 30 days to 10 years (3650 days). 730 days is 2 years.');
    await userEvent.click(screen.getByRole('button', { name: 'Save period' }));
    expect(
      await screen.findByText('Saved. Sheets are kept for 730 days after a quiz closes.'),
    ).toHaveAttribute('role', 'status');
    // Longer keeps everything: no question asked.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await patches(calls)[0]!.json()).toEqual({ retentionDays: 730 });
  });

  it('explains a period out of range in its own words instead of sending it', async () => {
    const calls = account((body) => json(200, { ...ME.company, ...body }));
    const days = await screen.findByLabelText('Keep sheets for, in days');
    await userEvent.clear(days);
    await userEvent.type(days, '7');
    await userEvent.click(screen.getByRole('button', { name: 'Save period' }));
    expect(days).toHaveAccessibleDescription('Enter a whole number from 30 to 3650.');
    expect(days).toHaveFocus();

    await userEvent.clear(days);
    expect(days).not.toHaveAttribute('aria-invalid');
    await userEvent.click(screen.getByRole('button', { name: 'Save period' }));
    expect(days).toHaveAccessibleDescription('Fill this in.');
    expect(patches(calls)).toHaveLength(0);
  });

  it('asks before a shorter period, because older sheets then go at the next clean-up', async () => {
    const calls = account((body) => json(200, { ...ME.company, ...body }));
    const days = await screen.findByLabelText('Keep sheets for, in days');
    await userEvent.clear(days);
    await userEvent.type(days, '90');
    await userEvent.click(screen.getByRole('button', { name: 'Save period' }));
    const dialog = screen.getByRole('dialog', { name: 'Keep sheets for 90 days instead of 365?' });
    expect(dialog).toHaveTextContent(
      'Sheets of quizzes closed more than 90 days ago are deleted at the next clean-up, within 6 hours. This cannot be undone.',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(patches(calls)).toHaveLength(0);

    await userEvent.click(screen.getByRole('button', { name: 'Save period' }));
    await userEvent.click(screen.getByRole('button', { name: 'Shorten the period' }));
    expect(
      await screen.findByText('Saved. Sheets are kept for 90 days after a quiz closes.'),
    ).toBeInTheDocument();
    expect(await patches(calls)[0]!.json()).toEqual({ retentionDays: 90 });
  });

  it('shows an editor the period without a way to change it', async () => {
    mockApi({
      'GET /api/auth/me': () =>
        json(200, {
          ...ME,
          user: { ...ME.user, role: 'editor' },
          company: { ...ME.company, retentionDays: 90 },
        }),
      'GET /api/auth/sessions': () => json(200, { otherDevices: 0 }),
    });
    renderAt('/account');
    const section = await screen.findByRole('region', { name: 'Answer sheets' });
    expect(within(section).getByRole('term')).toHaveTextContent('Kept for');
    expect(within(section).getAllByRole('definition')[0]).toHaveTextContent('90 days');
    expect(
      within(section).getByText(/that is about 3 months\. Only the owner can change this\./),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Keep sheets for, in days')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save period' })).not.toBeInTheDocument();
  });

  it('says so when the owner was made an editor meanwhile, and turns the page read-only', async () => {
    let role: 'owner' | 'editor' = 'owner';
    mockApi({
      'GET /api/auth/me': () => json(200, { ...ME, user: { ...ME.user, role } }),
      'GET /api/auth/sessions': () => json(200, { otherDevices: 0 }),
      'PATCH /api/company': () => {
        role = 'editor';
        return json(403, {
          error: {
            code: 'forbidden',
            message: 'Only the company owner can do this. Reload to see your current role.',
          },
        });
      },
    });
    renderAt('/account');
    const days = await screen.findByLabelText('Keep sheets for, in days');
    await userEvent.clear(days);
    await userEvent.type(days, '400');
    await userEvent.click(screen.getByRole('button', { name: 'Save period' }));
    expect(
      await screen.findByText('Another owner has made you an editor, so this was not saved.'),
    ).toHaveAttribute('role', 'alert');
    await waitFor(() => expect(screen.queryByLabelText('Keep sheets for, in days')).not.toBeInTheDocument());
    expect(screen.queryByLabelText('Company name')).not.toBeInTheDocument();
    expect(
      screen.getByText('Another owner has made you an editor, so this was not saved.'),
    ).toBeInTheDocument();
  });
});

describe('the company’s sheet colour', () => {
  afterEach(() => {
    delete document.documentElement.dataset.theme;
  });
  const html = document.documentElement;

  it('lets the owner try an ink, save it, and keeps the saved one after leaving', async () => {
    let company = ME.company;
    const calls = mockApi({
      'GET /api/auth/me': () => json(200, { ...ME, company }),
      'GET /api/auth/sessions': () => json(200, { otherDevices: 0 }),
      'PATCH /api/company': async (request) => {
        company = { ...company, ...((await request.json()) as object) };
        return json(200, company);
      },
      'GET /api/quizzes': () => json(200, []),
    });
    const router = renderAt('/account');
    const colours = await screen.findByRole('radiogroup', { name: 'Sheet colour' });
    expect(colours).toHaveAccessibleDescription('Participants see their sheets in this colour too.');
    expect(within(colours).getByRole('radio', { name: 'Form green' })).toBeChecked();
    expect(html).not.toHaveAttribute('data-theme');
    expect(screen.getByRole('button', { name: 'Save colour' })).toBeDisabled();

    // Trying a colour shows it at once; leaving without saving goes back to the company's.
    await userEvent.click(within(colours).getByRole('radio', { name: 'Plum' }));
    expect(html).toHaveAttribute('data-theme', 'plum');
    await act(() => router.navigate('/quizzes'));
    await screen.findByRole('heading', { name: 'Quizzes' });
    expect(html).not.toHaveAttribute('data-theme');
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);

    await act(() => router.navigate('/account'));
    await userEvent.click(await screen.findByRole('radio', { name: 'Ink blue' }));
    expect(html).toHaveAttribute('data-theme', 'ink');
    await userEvent.click(screen.getByRole('button', { name: 'Save colour' }));
    expect(await screen.findByText(/Saved\. New sheets/)).toBeInTheDocument();
    const patch = calls.find((c) => c.method === 'PATCH')!;
    expect(await patch.json()).toEqual({ theme: 'ink' });

    await act(() => router.navigate('/quizzes'));
    await screen.findByRole('heading', { name: 'Quizzes' });
    expect(html).toHaveAttribute('data-theme', 'ink');
  });

  it('shows an editor the colour without a way to change it', async () => {
    mockApi({
      'GET /api/auth/me': () =>
        json(200, {
          ...ME,
          user: { ...ME.user, role: 'editor' },
          company: { ...ME.company, theme: 'plum' },
        }),
      'GET /api/auth/sessions': () => json(200, { otherDevices: 0 }),
    });
    renderAt('/account');
    const colours = await screen.findByRole('radiogroup', { name: 'Sheet colour' });
    expect(html).toHaveAttribute('data-theme', 'plum');
    expect(within(colours).getByRole('radio', { name: 'Plum' })).toBeChecked();
    for (const radio of within(colours).getAllByRole('radio')) expect(radio).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save colour' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Company name')).not.toBeInTheDocument();
    expect(
      screen.getByText(
        'Only the owner can rename the company, change its colour or how long sheets are kept.',
      ),
    ).toBeInTheDocument();
  });

  it('prints the presenter screen in the company ink', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, { ...ME, company: { ...ME.company, theme: 'slate' } }),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, liveQuiz()),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, liveResults()),
    });
    renderAt(`/quizzes/${QUIZ_ID}/present`);
    await screen.findByRole('table', { name: 'Top scores' });
    expect(html).toHaveAttribute('data-theme', 'slate');
  });

  it('takes the colour off when the person signs out', async () => {
    let signedIn = true;
    mockApi({
      'GET /api/auth/me': () =>
        signedIn ? json(200, { ...ME, company: { ...ME.company, theme: 'teal' } }) : unauthorized(),
      'GET /api/auth/options': () => json(200, { allowSignup: true }),
      'POST /api/auth/logout': () => {
        signedIn = false;
        return new Response(null, { status: 204 });
      },
      'GET /api/quizzes': () => json(200, []),
    });
    const router = renderAt('/quizzes');
    await screen.findByRole('heading', { name: 'Quizzes' });
    expect(html).toHaveAttribute('data-theme', 'teal');
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'));
    expect(html).not.toHaveAttribute('data-theme');
  });

  it('treats an unknown colour from the server as the default green', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, { ...ME, company: { ...ME.company, theme: 'neon' } }),
      'GET /api/quizzes': () => json(200, []),
    });
    renderAt('/quizzes');
    await screen.findByRole('heading', { name: 'Quizzes' });
    expect(html).not.toHaveAttribute('data-theme');
  });
});

describe('light or dark', () => {
  afterEach(() => {
    delete document.documentElement.dataset.mode;
    vi.restoreAllMocks();
  });
  const html = document.documentElement;
  const account = () =>
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      'GET /api/auth/sessions': () => json(200, { otherDevices: 0 }),
    });

  it('switches at once and remembers the choice on this device', async () => {
    account();
    renderAt('/account');
    const system = await screen.findByRole('radio', { name: 'System' });
    expect(system).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'Dark' }));
    expect(html).toHaveAttribute('data-mode', 'dark');
    expect(window.localStorage.getItem('zduno.mode')).toBe('dark');
    await userEvent.click(screen.getByRole('radio', { name: 'System' }));
    expect(html).not.toHaveAttribute('data-mode');
    expect(window.localStorage.getItem('zduno.mode')).toBeNull();
  });

  it('opens with the remembered choice and ignores a stored value it does not know', async () => {
    window.localStorage.setItem('zduno.mode', 'light');
    expect(storedMode()).toBe('light');
    account();
    renderAt('/account');
    expect(await screen.findByRole('radio', { name: 'Light' })).toBeChecked();
    window.localStorage.setItem('zduno.mode', 'sepia');
    expect(storedMode()).toBe('system');
  });

  it('still switches when the browser refuses to store it', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(storedMode()).toBe('system');
    account();
    renderAt('/account');
    await userEvent.click(await screen.findByRole('radio', { name: 'Light' }));
    expect(html).toHaveAttribute('data-mode', 'light');
  });
});

describe('the team', () => {
  it('hands the owner a one-time password for a new teammate', async () => {
    const calls = mockApi({
      'GET /api/auth/me': () => json(200, ME),
      'GET /api/users': () =>
        json(200, [
          {
            id: 'u1',
            email: 'olga@acme.test',
            name: 'Olga',
            role: 'owner',
            mustChangePassword: false,
            createdAt: '',
          },
        ]),
      'POST /api/users': () =>
        json(201, {
          user: {
            id: 'u2',
            email: 'ed@acme.test',
            name: 'Ed',
            role: 'editor',
            mustChangePassword: true,
            createdAt: '',
          },
          temporaryPassword: 'abcd-efgh-jkmn-pqrs',
        }),
    });
    renderAt('/team');
    expect(await screen.findByText('(you)')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Name'), 'Ed');
    await userEvent.type(screen.getByLabelText('Work email'), 'ed@acme.test');
    await userEvent.click(screen.getByRole('button', { name: 'Add teammate' }));
    expect(await screen.findByText('abcd-efgh-jkmn-pqrs')).toBeInTheDocument();
    const add = calls.find((c) => c.method === 'POST')!;
    expect(await add.json()).toEqual({ name: 'Ed', email: 'ed@acme.test', role: 'editor' });
  });
});

describe('keeping a live quiz up to date', () => {
  it('re-reads a live quiz and drops the code once a colleague closes it', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let closed = false;
    const results = liveResults();
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () =>
        json(
          200,
          closed ? { ...liveQuiz(), status: 'closed', closedAt: '2026-12-24T11:00:00.000Z' } : liveQuiz(),
        ),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, results),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    expect(await screen.findByRole('img', { name: 'Code A B 3 X 9 K' })).toBeInTheDocument();
    closed = true;
    await act(() => vi.advanceTimersByTimeAsync(15_000));
    expect(await screen.findByText(/Participants can no longer join/)).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Code A B 3 X 9 K' })).not.toBeInTheDocument();
  });
});

describe('quiz actions on the live page', () => {
  const routes = (extra: Record<string, (request: Request) => Response | Promise<Response>> = {}) => {
    let closed = false;
    const calls = mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () =>
        json(
          200,
          closed ? { ...liveQuiz(), status: 'closed', closedAt: '2026-12-24T11:00:00.000Z' } : liveQuiz(),
        ),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, liveResults()),
      [`POST /api/quizzes/${QUIZ_ID}/close`]: () => {
        closed = true;
        return json(200, { ...liveQuiz(), status: 'closed' });
      },
      ...extra,
    });
    return calls;
  };

  it('closes the quiz only after confirming', async () => {
    const calls = routes();
    renderAt(`/quizzes/${QUIZ_ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Close quiz' }));
    const dialog = screen.getByRole('dialog', { name: 'Close this quiz?' });
    expect(calls.some((c) => c.url.endsWith('/close'))).toBe(false);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close quiz' }));
    expect(await screen.findByText(/Participants can no longer join/)).toBeInTheDocument();
    expect(calls.filter((c) => c.url.endsWith('/close'))).toHaveLength(1);
  });

  it('treats a quiz a colleague already closed as closed', async () => {
    routes({
      [`POST /api/quizzes/${QUIZ_ID}/close`]: () =>
        json(409, {
          error: { code: 'not_live', message: 'Only a live quiz can be closed. Reload to see its status.' },
        }),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Close quiz' }));
    await userEvent.click(
      within(screen.getByRole('dialog', { name: 'Close this quiz?' })).getByRole('button', {
        name: 'Close quiz',
      }),
    );
    expect(await screen.findByText('A colleague had already closed this quiz.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('deletes the quiz after confirming and goes back to the list', async () => {
    const calls = routes({
      [`DELETE /api/quizzes/${QUIZ_ID}`]: () => new Response(null, { status: 204 }),
      'GET /api/quizzes': () => json(200, []),
    });
    const router = renderAt(`/quizzes/${QUIZ_ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete quiz' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete this quiz and its results?' });
    expect(dialog).toHaveTextContent('2 answer sheets will be deleted');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete quiz' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/quizzes'));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(true);
  });

  it('copies the quiz into a new draft and opens it', async () => {
    const COPY_ID = '44444444-4444-4444-8444-444444444444';
    routes({
      [`POST /api/quizzes/${QUIZ_ID}/duplicate`]: () => json(201, quiz({ id: COPY_ID, title: 'Copy' })),
      [`GET /api/quizzes/${COPY_ID}`]: () => json(200, quiz({ id: COPY_ID, title: 'Copy' })),
    });
    const router = renderAt(`/quizzes/${QUIZ_ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Duplicate to edit' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/quizzes/${COPY_ID}`));
  });

  it('saves the quiz as a template for the company', async () => {
    routes({ [`POST /api/quizzes/${QUIZ_ID}/save-as-template`]: () => json(201, { id: 't9' }) });
    renderAt(`/quizzes/${QUIZ_ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Save as template' }));
    expect(await screen.findByText('Saved as a template for your company.')).toBeInTheDocument();
  });

  it('explains the presenter screen and copies the code without renaming the button', async () => {
    routes();
    renderAt(`/quizzes/${QUIZ_ID}`);
    expect(await screen.findByRole('link', { name: 'Open presenter screen' })).toHaveAccessibleDescription(
      /for a projector/,
    );
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const copy = screen.getByRole('button', { name: 'Copy code' });
    await userEvent.click(copy);
    expect(writeText).toHaveBeenCalledWith('AB3X9K');
    expect(await screen.findByText('Copied.')).toHaveAttribute('role', 'status');
    expect(copy).toHaveAccessibleName('Copy code');
  });
});

describe('the presenter screen for a first-time organizer', () => {
  it('says how long the quiz is, that nobody waits for a start, and closes it after confirming', async () => {
    let closed = false;
    const calls = mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () =>
        json(200, {
          ...liveQuiz(),
          status: closed ? 'closed' : 'published',
          questions: [{ type: 'text', prompt: 'Number?', points: 1, options: [], answers: ['112'] }],
        }),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => {
        const results = liveResults();
        if (closed) results.quiz.status = 'closed';
        return json(200, results);
      },
      [`POST /api/quizzes/${QUIZ_ID}/close`]: () => {
        closed = true;
        return json(200, { ...liveQuiz(), status: 'closed' });
      },
    });
    renderAt(`/quizzes/${QUIZ_ID}/present`);
    expect(await screen.findByText('1 question · 3 min')).toBeInTheDocument();
    expect(screen.getByText(/at their own pace: there is no start to wait for/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Close quiz' }));
    const dialog = screen.getByRole('dialog', { name: 'Close this quiz?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close quiz' }));
    expect(await screen.findByText('This quiz is closed.')).toBeInTheDocument();
    expect(calls.filter((c) => c.url.endsWith('/close'))).toHaveLength(1);
  });
});

describe('results before anyone handed in', () => {
  it('shows a dash for the pass rate', async () => {
    const results = liveResults();
    results.quiz.passPercent = 80;
    results.summary = { ...results.summary, finished: 0, passed: 0, averagePercent: null, bestScore: null };
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, { ...liveQuiz(), passPercent: 80 }),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, results),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    // The pass rate sits in the "For office use" box, its figure under its label.
    const passed = await screen.findByRole('columnheader', { name: 'Passed (80%)' });
    const office = screen.getByRole('table', { name: 'For office use' });
    const column = within(office).getAllByRole('columnheader').indexOf(passed);
    expect(within(office).getAllByRole('cell')[column]).toHaveTextContent('—');
    expect(screen.queryByText('0 of 0')).not.toBeInTheDocument();
    // Names wrap between words, never inside one.
    const name = screen.getByRole('link', { name: 'Open Bea’s sheet' }).closest('td')!;
    expect(name).toHaveClass('break-normal');
    expect(name).not.toHaveClass('break-words');
  });
});

describe('editing a draft that changed elsewhere', () => {
  const draftWithQuestion = () =>
    quiz({
      updatedAt: '2026-12-24T10:00:00.000Z',
      maxScore: 1,
      questions: [{ type: 'text', prompt: 'Number?', points: 1, options: [], answers: ['112'] }],
    });

  it('offers the published quiz when a colleague published it meanwhile', async () => {
    let published = false;
    const calls = mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, published ? liveQuiz() : draftWithQuestion()),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, liveResults()),
      [`PATCH /api/quizzes/${QUIZ_ID}`]: () => {
        published = true;
        return json(409, {
          error: { code: 'quiz_locked', message: 'The quiz was published meanwhile. Reload the page.' },
        });
      },
    });
    const quizReads = () => calls.filter((c) => c.method === 'GET' && c.url.endsWith(`/quizzes/${QUIZ_ID}`));
    renderAt(`/quizzes/${QUIZ_ID}`);
    await userEvent.type(await screen.findByLabelText('Title'), ' 2');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText(/A colleague published this quiz meanwhile/)).toBeInTheDocument();
    // The refusal does not reload the quiz by itself: the published version would replace the
    // editor, taking the message and the unsaved title with it before anyone could read them.
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(quizReads()).toHaveLength(1);
    expect(screen.getByLabelText('Title')).toHaveValue('Fire safety drill 2');
    await userEvent.click(screen.getByRole('button', { name: 'Open the published quiz' }));
    expect(await screen.findByRole('img', { name: 'Code A B 3 X 9 K' })).toBeInTheDocument();
  });

  it('keeps the editor and its message when publishing finds the quiz already published', async () => {
    let published = false;
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, published ? liveQuiz() : draftWithQuestion()),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, liveResults()),
      [`POST /api/quizzes/${QUIZ_ID}/publish`]: () => {
        published = true;
        return json(409, { error: { code: 'quiz_locked', message: 'The quiz is already published.' } });
      },
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Publish' }));
    await userEvent.click(screen.getByRole('button', { name: 'Publish and get the code' }));
    expect(await screen.findByText(/A colleague published this quiz meanwhile/)).toBeInTheDocument();
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(screen.getByRole('button', { name: 'Open the published quiz' })).toBeInTheDocument();
  });

  it('keeps the title saved when the questions fail, and sends them on top of it next time', async () => {
    let failQuestions = true;
    const calls = mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, draftWithQuestion()),
      [`PATCH /api/quizzes/${QUIZ_ID}`]: () =>
        json(200, { ...draftWithQuestion(), title: 'New', updatedAt: '2026-12-24T10:05:00.000Z' }),
      [`PUT /api/quizzes/${QUIZ_ID}/questions`]: () =>
        failQuestions
          ? json(500, {
              error: { code: 'internal_error', message: 'Something went wrong on our side. Try again.' },
            })
          : json(200, { ...draftWithQuestion(), updatedAt: '2026-12-24T10:06:00.000Z' }),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    await userEvent.type(await screen.findByLabelText('Title'), ' 2');
    await userEvent.type(screen.getByRole('textbox', { name: 'Question 1' }), ' now');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong on our side. Try again.',
    );
    expect(screen.getByText('You have unsaved changes.')).toBeInTheDocument();

    failQuestions = false;
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await screen.findByText('All changes are saved.');
    const puts = calls.filter((c) => c.method === 'PUT');
    expect(puts.map((c) => c.headers.get('if-match'))).toEqual([
      '"2026-12-24T10:05:00.000Z"',
      '"2026-12-24T10:05:00.000Z"',
    ]);
    // Saved: the button stays focusable (aria-disabled), so focus does not fall to the page.
    const save = screen.getByRole('button', { name: 'Save draft' });
    expect(save).toHaveAttribute('aria-disabled', 'true');
    expect(save).toHaveFocus();
  });

  it('moves focus to the live quiz and announces the code after publishing', async () => {
    let published = false;
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, published ? liveQuiz() : draftWithQuestion()),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, liveResults()),
      [`POST /api/quizzes/${QUIZ_ID}/publish`]: () => {
        published = true;
        return json(200, liveQuiz());
      },
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Publish' }));
    await userEvent.click(screen.getByRole('button', { name: 'Publish and get the code' }));
    const heading = await screen.findByRole('heading', { level: 1, name: 'Fire safety drill' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getByText('Published. Code AB3X9K')).toHaveAttribute('role', 'status');
  });
});

describe('a session that ends while the panel is open', () => {
  it('goes to sign-in once, says why, and comes back after signing in', async () => {
    let session: 'open' | 'ended' | 'new' = 'open';
    mockApi({
      'GET /api/auth/me': () => (session === 'ended' ? unauthorized() : json(200, ME)),
      'GET /api/auth/options': () => json(200, { allowSignup: true }),
      'GET /api/quizzes': () => json(200, []),
      'GET /api/templates': () => (session === 'ended' ? unauthorized() : json(200, [])),
      'POST /api/auth/login': () => {
        session = 'new';
        return json(200, ME);
      },
    });
    const router = renderAt('/quizzes');
    await screen.findByRole('heading', { name: 'Quizzes' });

    // Twelve hours without a request: the server has deleted the session.
    session = 'ended';
    await userEvent.click(screen.getByRole('link', { name: 'Templates' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'));
    expect(router.state.location.search).toBe('?next=%2Ftemplates');
    expect(await screen.findByRole('status')).toHaveTextContent(
      'You were signed out. ZDUNO ends a session after a long pause, some days after signing in, or at once when the password is reset or “Sign out other devices” is used elsewhere.',
    );
    // The profile still cached from before must not send the page back: it stays on sign-in.
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(router.state.location.pathname).toBe('/sign-in');

    await userEvent.type(screen.getByLabelText('Work email'), 'olga@acme.test');
    await userEvent.type(screen.getByLabelText('Password'), 'long enough password');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/templates'));
  });

  it('tells a teammate whose temporary password ran out to ask the owner for a new one', async () => {
    let ended = false;
    mockApi({
      'GET /api/auth/me': () =>
        ended
          ? unauthorized()
          : json(200, { ...ME, user: { ...ME.user, role: 'editor', mustChangePassword: true } }),
      'GET /api/auth/options': () => json(200, { allowSignup: true }),
      'POST /api/auth/password': () => {
        // Seven days later: the server ends the session opened with the temporary password.
        ended = true;
        return unauthorized();
      },
    });
    const router = renderAt('/set-password');
    await userEvent.type(await screen.findByLabelText('Temporary password'), 'abcd-abcd-abcd-abcd');
    await userEvent.type(screen.getByLabelText('New password'), 'a brand new password');
    await userEvent.type(screen.getByLabelText('New password again'), 'a brand new password');
    await userEvent.click(screen.getByRole('button', { name: 'Save and continue' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'You were signed out. A temporary password works for 7 days: if yours no longer does, ask the company owner for a new one.',
    );
  });

  it('says nothing of the kind to someone who simply opens the panel signed out', async () => {
    mockApi({
      'GET /api/auth/me': unauthorized,
      'GET /api/auth/options': () => json(200, { allowSignup: true }),
    });
    const router = renderAt('/quizzes');
    await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'));
    await screen.findByLabelText('Work email');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

describe('errors in plain words', () => {
  it('says to wait after too many tries and to check the internet when offline', async () => {
    let offline = false;
    mockApi({
      'GET /api/auth/me': unauthorized,
      'GET /api/auth/options': () => json(200, { allowSignup: true }),
      'POST /api/auth/login': () => {
        if (offline) throw new TypeError('Failed to fetch');
        return json(429, {
          error: { code: 'too_many_requests', message: 'Too many requests. Try again in 1 minute.' },
        });
      },
    });
    renderAt('/sign-in');
    await userEvent.type(await screen.findByLabelText('Work email'), 'olga@acme.test');
    await userEvent.type(screen.getByLabelText('Password'), 'long enough password');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many tries. Wait a minute and try again.',
    );

    offline = true;
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'No connection to ZDUNO. Check your internet and try again.',
      ),
    );
  });

  it('shows a calm page instead of a crash', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      'GET /api/quizzes': () => json(200, {}),
    });
    renderAt('/quizzes');
    expect(await screen.findByRole('heading', { name: 'This page did not open' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload the page' })).toBeInTheDocument();
    expect(screen.queryByText(/Unexpected Application Error/)).not.toBeInTheDocument();
    vi.restoreAllMocks();
  });
});

describe('changing a password', () => {
  const fill = async (current: string) => {
    await userEvent.type(await screen.findByLabelText(current), 'old password here');
    await userEvent.type(screen.getByLabelText('New password'), 'a brand new password');
    await userEvent.type(screen.getByLabelText('New password again'), 'a brand new password');
  };

  it('says when the current password is wrong, and keeps a lock message from the server', async () => {
    let locked = false;
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      'GET /api/auth/sessions': () => json(200, { otherDevices: 0 }),
      'POST /api/auth/password': () =>
        locked
          ? json(429, {
              error: {
                code: 'account_locked',
                message: 'Too many wrong passwords. Try again in 15 minutes.',
              },
            })
          : json(400, {
              error: {
                code: 'wrong_password',
                message: 'The current password is wrong. Check it and try again.',
              },
            }),
    });
    renderAt('/account');
    await fill('Current password');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The current password is wrong.');

    locked = true;
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Too many wrong passwords. Try again in 15 minutes.',
      ),
    );
  });

  it('lets a teammate with a temporary password continue to the quizzes', async () => {
    let mustChange = true;
    mockApi({
      'GET /api/auth/me': () =>
        json(200, { ...ME, user: { ...ME.user, role: 'editor', mustChangePassword: mustChange } }),
      'POST /api/auth/password': () => {
        mustChange = false;
        return new Response(null, { status: 204 });
      },
      'GET /api/quizzes': () => json(200, []),
    });
    const router = renderAt('/set-password');
    expect(
      await screen.findByText('The password you received works once. Set your own to continue.'),
    ).toBeInTheDocument();
    await fill('Temporary password');
    await userEvent.click(screen.getByRole('button', { name: 'Save and continue' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/quizzes'));
  });
});

describe('managing the team', () => {
  const ED = {
    id: 'u2',
    email: 'ed@acme.test',
    name: 'Ed',
    role: 'editor',
    mustChangePassword: false,
    createdAt: '',
  };
  const OLGA = { ...ME.user, createdAt: '' };

  it('changes a role, resets a password and removes a teammate', async () => {
    const calls = mockApi({
      'GET /api/auth/me': () => json(200, ME),
      'GET /api/users': () => json(200, [OLGA, ED]),
      'PATCH /api/users/u2': () => json(200, { ...ED, role: 'owner' }),
      'POST /api/users/u2/reset-password': () => json(200, { temporaryPassword: 'wxyz-wxyz-wxyz-wxyz' }),
      'DELETE /api/users/u2': () => new Response(null, { status: 204 }),
    });
    renderAt('/team');
    await userEvent.selectOptions(await screen.findByLabelText('Role of Ed'), 'Owner');
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
    expect(await calls.find((c) => c.method === 'PATCH')!.json()).toEqual({ role: 'owner' });

    await userEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(await screen.findByText('wxyz-wxyz-wxyz-wxyz')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    const dialog = screen.getByRole('dialog', { name: 'Remove Ed?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove from team' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
  });

  it('says when the email is already taken', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      'GET /api/users': () => json(200, [OLGA]),
      'POST /api/users': () =>
        json(409, {
          error: {
            code: 'email_taken',
            message: 'This email cannot be added. Ask your colleague which address they use for work.',
          },
        }),
    });
    renderAt('/team');
    await userEvent.type(await screen.findByLabelText('Name'), 'Ed');
    await userEvent.type(screen.getByLabelText('Work email'), 'ed@acme.test');
    await userEvent.click(screen.getByRole('button', { name: 'Add teammate' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This email cannot be added. Ask your colleague which address they use for work.',
    );
  });

  it('explains a refusal when another owner made this one an editor meanwhile', async () => {
    let role: 'owner' | 'editor' = 'owner';
    const forbidden = () => {
      role = 'editor';
      return json(403, {
        error: {
          code: 'forbidden',
          message: 'Only the company owner can do this. Reload to see your current role.',
        },
      });
    };
    mockApi({
      'GET /api/auth/me': () => json(200, { ...ME, user: { ...ME.user, role } }),
      'GET /api/users': () => json(200, [OLGA, ED]),
      'POST /api/users/u2/reset-password': forbidden,
    });
    renderAt('/team');
    await userEvent.click(await screen.findByRole('button', { name: 'Reset password' }));
    expect(
      await screen.findByText(
        'Another owner has made you an editor, so this was not done. Owners add teammates, reset passwords and change roles.',
      ),
    ).toHaveAttribute('role', 'alert');
    expect(screen.queryByRole('button', { name: 'Reset password' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Add a teammate' })).not.toBeInTheDocument();
    expect(screen.getByText('Only an owner can change the team.')).toBeInTheDocument();
  });

  it('keeps the explanation when adding a teammate is refused the same way', async () => {
    let role: 'owner' | 'editor' = 'owner';
    mockApi({
      'GET /api/auth/me': () => json(200, { ...ME, user: { ...ME.user, role } }),
      'GET /api/users': () => json(200, [OLGA]),
      'POST /api/users': () => {
        role = 'editor';
        return json(403, { error: { code: 'forbidden', message: 'Only the company owner can do this.' } });
      },
    });
    renderAt('/team');
    await userEvent.type(await screen.findByLabelText('Name'), 'Ed');
    await userEvent.type(screen.getByLabelText('Work email'), 'ed@acme.test');
    await userEvent.click(screen.getByRole('button', { name: 'Add teammate' }));
    // The form goes away with the owner role; the reason stays on the page.
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Add a teammate' })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Another owner has made you an editor, so this was not done.',
    );
  });

  it('shows an editor the team without ways to change it', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, { ...ME, user: { ...ME.user, id: 'u2', role: 'editor' } }),
      'GET /api/users': () => json(200, [OLGA, { ...ED }]),
    });
    renderAt('/team');
    expect(await screen.findByText('Only an owner can change the team.')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset password' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Add a teammate' })).not.toBeInTheDocument();
  });
});

describe('a new organizer’s first steps', () => {
  it('offers templates before a blank sheet and says the time limit is for the whole quiz', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      'GET /api/templates': () =>
        json(200, [
          {
            id: 'builtin:fire',
            source: 'builtin',
            title: 'Fire safety',
            description: '',
            timeLimitSeconds: 180,
            passPercent: null,
            questionCount: 5,
            createdAt: null,
          },
        ]),
    });
    renderAt('/quizzes/new');
    const use = await screen.findByRole('button', { name: 'Use template Fire safety' });
    const blank = screen.getByRole('heading', { name: 'Or start from a blank sheet' });
    expect(use.compareDocumentPosition(blank) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByLabelText('Time limit for the whole quiz')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show questions of Fire safety' })).toBeInTheDocument();
  });

  it('prints the default green swatch with the form ink, not a fixed colour', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      'GET /api/auth/sessions': () => json(200, { otherDevices: 0 }),
    });
    renderAt('/account');
    await screen.findByRole('radio', { name: 'Form green' });
    // The colour proof prints in the form ink of its own data-theme (shell.css), green included.
    const swatch = document.querySelector('[data-theme="form"]');
    expect(swatch).toHaveClass('proof');
    expect(swatch?.className).not.toMatch(/#2f7d55/i);
  });
});

describe('empty, loading and missing states', () => {
  it('prints an empty list as blank rows with a calm line', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      'GET /api/quizzes': () => json(200, []),
    });
    const { container } = render(
      <Provider store={makeStore()}>
        <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/quizzes'] })} />
      </Provider>,
    );
    expect(await screen.findByRole('heading', { name: 'No quizzes on file.' })).toBeInTheDocument();
    expect(container.querySelector('.blank-rows')).not.toBeNull();
  });

  it('announces loading once through a status region', async () => {
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      'GET /api/quizzes': () => new Promise<Response>(() => {}),
    });
    renderAt('/quizzes');
    await waitFor(() =>
      expect(screen.getAllByRole('status').some((el) => el.classList.contains('loading-rows'))).toBe(true),
    );
  });

  it('points an unknown address back to the quiz list', async () => {
    mockApi({ 'GET /api/auth/me': () => json(200, ME) });
    renderAt('/nowhere');
    expect(await screen.findByRole('heading', { name: 'No form at this address.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to all quizzes' })).toHaveAttribute('href', '/quizzes');
  });
});

describe('printing', () => {
  it('prints the results sheet from a button', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, liveQuiz()),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, liveResults()),
    });
    renderAt(`/quizzes/${QUIZ_ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Print results' }));
    expect(print).toHaveBeenCalledOnce();
    print.mockRestore();
  });

  it('prints the wall poster from a button', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    mockApi({
      'GET /api/auth/me': () => json(200, ME),
      [`GET /api/quizzes/${QUIZ_ID}`]: () => json(200, liveQuiz()),
      [`GET /api/quizzes/${QUIZ_ID}/results`]: () => json(200, liveResults()),
    });
    renderAt(`/quizzes/${QUIZ_ID}/present`);
    await userEvent.click(await screen.findByRole('button', { name: 'Print poster' }));
    expect(print).toHaveBeenCalledOnce();
    print.mockRestore();
  });
});
