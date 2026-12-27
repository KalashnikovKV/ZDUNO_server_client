import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIVE_CODE } from '../demo/company';
import { createDemoServer, DEMO_EMAIL } from '../demo/server';
import type {
  AttemptSheet,
  AuditPage,
  Member,
  Profile,
  QuizDetail,
  QuizResults,
  QuizSummary,
  TemplateSummary,
} from '../src/api/types';

/* The stand-in for the API behind the demo on GitHub Pages (demo/). */

let server: ReturnType<typeof createDemoServer>;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-27T10:00:00Z') });
  server = createDemoServer(window.localStorage);
});
afterEach(() => vi.useRealTimers());

const later = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000);

async function send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const response = await server.handle(
    new Request(`http://localhost/api/${path}`, {
      method,
      headers,
      ...(body !== undefined && { body: JSON.stringify(body) }),
    }),
  );
  const text = await response.text();
  const isJson = response.headers.get('content-type')?.includes('json');
  return { status: response.status, body: isJson ? JSON.parse(text) : text };
}
const get = async <T>(path: string) => (await send('GET', path)).body as T;
const refusal = async (...call: Parameters<typeof send>) => {
  const { status, body } = await send(...call);
  return [status, body.error?.code];
};
const listed = async (status: string) => (await get<QuizSummary[]>(`quizzes?status=${status}`))[0]!;

const question = (prompt = 'Two plus two?') => ({
  type: 'single',
  prompt,
  points: 2,
  options: [
    { text: 'Four', correct: true },
    { text: 'Five', correct: false },
  ],
});

describe('the demo company', () => {
  it('opens signed in, with a quiz of every status', async () => {
    const me = await get<Profile>('auth/me');
    expect(me).toMatchObject({ user: { role: 'owner', email: DEMO_EMAIL }, company: { name: 'Demo Café' } });
    const quizzes = await get<QuizSummary[]>('quizzes');
    expect(new Set(quizzes.map(({ status }) => status))).toEqual(new Set(['published', 'draft', 'closed']));
    expect(quizzes[0]).toMatchObject({ status: 'published', accessCode: LIVE_CODE });
    // Only addresses that belong to nobody.
    for (const { email } of await get<Member[]>('users')) expect(email).toMatch(/@example\.com$/);
  });

  it('fills the live quiz while the visitor looks', async () => {
    const { id } = await listed('published');
    const before = await get<QuizResults>(`quizzes/${id}/results`);
    expect(before.summary.participants).toBeGreaterThanOrEqual(6);
    later(120);
    const after = await get<QuizResults>(`quizzes/${id}/results`);
    expect(after.summary.participants).toBeGreaterThan(before.summary.participants);
    later(15 * 60);
    const end = await get<QuizResults>(`quizzes/${id}/results`);
    expect(end.summary).toMatchObject({ participants: 13, finished: 13, inProgress: 0 });
  });

  it('counts the results the way the table shows them', async () => {
    const quizzes = await get<QuizSummary[]>('quizzes?status=closed');
    const quiz = quizzes.find(({ title }) => title === 'Food hygiene check')!;
    const results = await get<QuizResults>(`quizzes/${quiz.id}/results`);
    expect(results.attempts).toHaveLength(quiz.attemptCount);
    const scores = results.attempts.map(({ score }) => score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(results.summary.passed).toBe(results.attempts.filter(({ passed }) => passed).length);
    expect(results.attempts.filter(({ sheetsByThisPerson }) => sheetsByThisPerson === 2)).toHaveLength(4);
    for (const { answered, options, type } of results.questions) {
      expect(answered).toBeLessThanOrEqual(results.attempts.length);
      if (type === 'single') expect(options.reduce((sum, { chosen }) => sum + chosen, 0)).toBe(answered);
    }

    const row = results.attempts[0]!;
    const sheet = await get<AttemptSheet>(`quizzes/${quiz.id}/attempts/${row.id}`);
    expect(sheet.attempt).toEqual(row);
    expect(sheet.questions.reduce((sum, { pointsAwarded }) => sum + pointsAwarded, 0)).toBe(row.score);

    const csv = await get<string>(`quizzes/${quiz.id}/results.csv`);
    expect(csv.trim().split('\r\n')).toHaveLength(results.attempts.length + 1);
    expect(csv).toContain('Employee number');
  });
});

describe('what the visitor does', () => {
  it('takes a quiz from a template to its last sheet', async () => {
    const templates = await get<TemplateSummary[]>('templates');
    const ready = templates.find(({ source }) => source === 'builtin')!;
    const draft = (await send('POST', 'quizzes/from-template', { templateId: ready.id })).body as QuizDetail;
    expect(draft).toMatchObject({ status: 'draft', templateUnchanged: true, title: ready.title });

    const version = { 'If-Match': `"${draft.updatedAt}"` };
    const saved = await send('PUT', `quizzes/${draft.id}/questions`, [question()], version);
    expect(saved.body).toMatchObject({ templateUnchanged: false, maxScore: 2 });
    expect(await refusal('PUT', `quizzes/${draft.id}/questions`, [question()], version)).toEqual([
      412,
      'draft_changed',
    ]);
    const unfinished = await send('PUT', `quizzes/${draft.id}/questions`, [question(), question(' ')]);
    expect(unfinished.body.error.details).toEqual([{ path: '1', message: 'Write the question.' }]);

    const live = (await send('POST', `quizzes/${draft.id}/publish`)).body as QuizDetail;
    expect(live.accessCode).toMatch(/^[A-Z2-9]{6}$/);
    expect(live.attemptCount).toBe(0);
    expect(await refusal('PATCH', `quizzes/${draft.id}`, { title: 'New' })).toEqual([409, 'quiz_locked']);
    later(60);
    expect((await get<QuizResults>(`quizzes/${draft.id}/results`)).summary.participants).toBeGreaterThan(2);

    await send('POST', `quizzes/${draft.id}/close`);
    const closed = await get<QuizResults>(`quizzes/${draft.id}/results`);
    expect(closed.summary.inProgress).toBe(0);
    later(600);
    expect((await get<QuizResults>(`quizzes/${draft.id}/results`)).attempts).toEqual(closed.attempts);

    const { id } = closed.attempts[0]!;
    expect((await send('DELETE', `quizzes/${draft.id}/attempts/${id}`)).status).toBe(204);
    expect((await get<QuizDetail>(`quizzes/${draft.id}`)).attemptCount).toBe(closed.attempts.length - 1);
    expect((await send('DELETE', `quizzes/${draft.id}`)).status).toBe(204);
    expect(await refusal('GET', `quizzes/${draft.id}`)).toEqual([404, 'not_found']);

    const { events } = await get<AuditPage>('audit');
    expect(events.slice(0, 4).map(({ action }) => action)).toEqual([
      'quiz.delete',
      'sheet.remove',
      'quiz.close',
      'quiz.publish',
    ]);
  });

  it('copies quizzes and keeps templates apart from them', async () => {
    const { id, title } = await listed('published');
    const copy = (await send('POST', `quizzes/${id}/duplicate`)).body as QuizDetail;
    expect(copy).toMatchObject({ title: `Copy of ${title}`, status: 'draft', attemptCount: 0 });
    const { body } = await send('POST', `quizzes/${id}/save-as-template`);
    expect((await get<TemplateSummary[]>('templates'))[0]).toMatchObject({ id: body.id, source: 'company' });
    expect(await refusal('GET', `quizzes/${body.id}`)).toEqual([404, 'not_found']);
    expect((await send('DELETE', `templates/${body.id}`)).status).toBe(204);
  });

  it('runs the team and the company, and refuses what the server refuses', async () => {
    const [me, sam] = await get<Member[]>('users');
    expect(await refusal('PATCH', `users/${me!.id}`, { role: 'editor' })).toEqual([400, 'own_role']);
    expect(await refusal('DELETE', `users/${me!.id}`)).toEqual([400, 'own_account']);
    const added = await send('POST', 'users', { email: 'kim@example.com', name: 'Kim', role: 'editor' });
    expect(added.body.temporaryPassword).toMatch(/^(\w{4}-){3}\w{4}$/);
    expect(await refusal('POST', 'users', { email: 'KIM@example.com', name: 'Kim' })).toEqual([
      409,
      'email_taken',
    ]);
    await send('PATCH', `users/${sam!.id}`, { role: 'owner' });
    expect(await refusal('POST', `users/${sam!.id}/reset-password`)).toEqual([403, 'owner_reset_forbidden']);

    // A refused change leaves nothing behind.
    expect(await refusal('PATCH', 'company', { name: 'Other', retentionDays: 5 })).toEqual([
      400,
      'validation_error',
    ]);
    expect((await get<Profile>('auth/me')).company.name).toBe('Demo Café');
    await send('PATCH', 'company', { theme: 'plum' });
    expect((await get<AuditPage>('audit')).events[0]?.details).toEqual({
      theme: { from: 'teal', to: 'plum' },
    });
  });

  it('is shared by every tab, until it starts over', async () => {
    const draft = (await send('POST', 'quizzes', { title: 'Mine' })).body as QuizDetail;
    const otherTab = server;
    server = createDemoServer(window.localStorage);
    expect((await get<QuizDetail>(`quizzes/${draft.id}`)).title).toBe('Mine');
    server.startOver();
    server = otherTab;
    expect(await refusal('GET', `quizzes/${draft.id}`)).toEqual([404, 'not_found']);

    const { id } = await listed('draft');
    later(25 * 60 * 60);
    expect((await listed('draft')).id).not.toBe(id);
  });

  it('works where the browser refuses storage', async () => {
    const refuse = () => {
      throw new Error('refused');
    };
    server = createDemoServer({ getItem: refuse, setItem: refuse });
    const draft = (await send('POST', 'quizzes', { title: 'Mine' })).body as QuizDetail;
    expect((await get<QuizDetail>(`quizzes/${draft.id}`)).title).toBe('Mine');
  });

  it('signs out for real and takes no password but its own button', async () => {
    await send('POST', 'auth/logout');
    expect(await refusal('GET', 'auth/me')).toEqual([401, 'unauthorized']);
    expect(await refusal('GET', 'quizzes')).toEqual([401, 'unauthorized']);
    expect(await refusal('POST', 'auth/login', { email: 'me@work.test', password: 'x' })).toEqual([
      401,
      'unauthorized',
    ]);
    expect((await send('POST', 'auth/login', { email: DEMO_EMAIL, password: 'demo' })).status).toBe(200);
    expect((await send('GET', 'quizzes')).status).toBe(200);
  });
});

describe('the production panel', () => {
  it('never reaches into demo/', () => {
    const sources = import.meta.glob<string>(['../src/**/*.{ts,tsx}', '../index.html'], {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    expect(Object.keys(sources).length).toBeGreaterThan(50);
    for (const [file, source] of Object.entries(sources)) expect(source, file).not.toMatch(/demo\//);
  });
});
