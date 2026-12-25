import { vi } from 'vitest';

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
