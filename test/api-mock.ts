import { vi } from 'vitest';
import type { AuditEvent, AuditPage } from '../src/api/api';

type Handler = (request: Request) => Response | Promise<Response>;

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** What the API answers for an address it does not know (setNotFoundHandler in its app.ts). */
export const NOT_FOUND = {
  error: { code: 'not_found', message: 'This address does not exist. Check the link.' },
};

/** Replaces fetch with handlers keyed by "METHOD /path"; unknown routes answer 404 like the API. */
export function mockApi(routes: Record<string, Handler>) {
  const calls: Request[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init);
    calls.push(request.clone());
    const handler = routes[`${request.method} ${new URL(request.url).pathname}`];
    return handler ? handler(request) : json(404, NOT_FOUND);
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

/** One activity-log entry as GET /api/audit returns it (contract D); the actor defaults to Olga. */
export function auditEvent(overrides: Partial<AuditEvent> = {}): AuditEvent {
  return {
    id: crypto.randomUUID(),
    at: '2026-12-24T10:00:00.000Z',
    actor: { id: 'u1', name: 'Olga' },
    action: 'quiz.publish',
    target: { type: 'quiz', id: '33333333-3333-4333-8333-333333333333', label: 'Fire safety drill' },
    details: {},
    ...overrides,
  };
}

/** A page of the activity log; `next` is the `before` of the older page, null for the last one. */
export const auditPage = (events: AuditEvent[], next: string | null = null): AuditPage => ({ events, next });

/** POST /api/users/:id/reset-password for another owner (contract D). */
export const OWNER_RESET_FORBIDDEN = {
  error: {
    code: 'owner_reset_forbidden',
    message: 'Owners change their own password in Account. Make them an editor first if you must reset it.',
  },
};
