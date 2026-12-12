import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError, NETWORK_ERROR_MESSAGE, apiFetch, buildQuery } from './client.js';

const jsonResponse = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const stubFetch = (impl) => vi.stubGlobal('fetch', vi.fn(impl));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('apiFetch errors', () => {
  it('turns a backend { error: { message, details } } response into an ApiError', async () => {
    const details = [{ field: 'title', message: 'Too small: expected string to have >=3 characters' }];
    stubFetch(async () => jsonResponse(400, { error: { message: 'Validation failed', details } }));

    const err = await apiFetch('/api/incidents').catch((e) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(err).toBeInstanceOf(Error);
    expect(err.status).toBe(400);
    expect(err.message).toBe('Validation failed');
    expect(err.details).toEqual(details);
  });

  it('keeps the status for a 404 with no details', async () => {
    stubFetch(async () => jsonResponse(404, { error: { message: 'Incident not found' } }));

    const err = await apiFetch('/api/incidents/x').catch((e) => e);

    expect(err).toMatchObject({ status: 404, message: 'Incident not found', details: null });
  });

  it('uses a generic message when the error body is not JSON', async () => {
    stubFetch(async () => new Response('<html>Bad Gateway</html>', { status: 502 }));

    const err = await apiFetch('/api/stats').catch((e) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 502, message: 'Request failed (HTTP 502)', details: null });
  });

  it('reports a network failure as status 0 with a generic message', async () => {
    stubFetch(async () => {
      throw new TypeError('Failed to fetch');
    });

    const err = await apiFetch('/api/stats').catch((e) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 0, message: NETWORK_ERROR_MESSAGE, details: null });
  });

  it('re-throws an abort untouched instead of wrapping it', async () => {
    const controller = new AbortController();
    stubFetch(async () => {
      throw new DOMException('The operation was aborted.', 'AbortError');
    });
    controller.abort();

    const err = await apiFetch('/api/stats', { signal: controller.signal }).catch((e) => e);

    expect(err).not.toBeInstanceOf(ApiError);
    expect(err.name).toBe('AbortError');
  });
});

describe('apiFetch success', () => {
  it('returns parsed JSON and sends the query string and JSON body', async () => {
    stubFetch(async () => jsonResponse(200, { data: [], pagination: { page: 1 } }));

    const result = await apiFetch('/api/incidents', {
      method: 'POST',
      params: { status: 'triggered', q: '', page: 2, severity: undefined },
      body: { title: 'x' },
    });

    expect(result).toEqual({ data: [], pagination: { page: 1 } });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('/api/incidents?status=triggered&page=2');
    expect(init.method).toBe('POST');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(init.body).toBe('{"title":"x"}');
  });

  it('returns null for an empty 204 body', async () => {
    stubFetch(async () => new Response(null, { status: 204 }));
    await expect(apiFetch('/api/incidents/1', { method: 'DELETE' })).resolves.toBeNull();
  });
});

describe('buildQuery', () => {
  it('drops empty values and returns "" when nothing is left', () => {
    expect(buildQuery({ a: '', b: null, c: undefined })).toBe('');
    expect(buildQuery({ q: 'db down', page: 1 })).toBe('?q=db+down&page=1');
  });
});
