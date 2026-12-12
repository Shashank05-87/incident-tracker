import { vi } from 'vitest';

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export const noContent = () => new Response(null, { status: 204 });

export const apiError = (status, message, details) =>
  json({ error: { message, ...(details !== undefined ? { details } : {}) } }, status);

/**
 * Stubs global fetch. `routes` maps "METHOD /path" to a responder `(body, init) => Response` (or a
 * Promise of one); `body` is the parsed JSON request body. A request with no route gets a 500 naming it,
 * so a test that hits an unexpected endpoint fails loudly.
 */
export function stubFetch(routes) {
  const fetchMock = vi.fn(async (url, init = {}) => {
    const method = init.method ?? 'GET';
    const respond = routes[`${method} ${url}`];
    if (!respond) return apiError(500, `Unexpected request: ${method} ${url}`);
    const body = init.body ? JSON.parse(init.body) : undefined;
    return respond(body, init);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** [method, url, parsedBody] for every call so far. */
export const requests = (fetchMock) =>
  fetchMock.mock.calls.map(([url, init = {}]) => [
    init.method ?? 'GET',
    url,
    init.body ? JSON.parse(init.body) : undefined,
  ]);

/** A promise plus its resolve function, to hold a response back while asserting the pending state. */
export function deferred() {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
