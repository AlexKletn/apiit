import { expect, jest, test } from '@jest/globals';
import { host } from '../../src/index.js';
import { http, stream } from '../../src/http/index.js';
import type { HttpMiddleware, HttpResponse } from '../../src/http/index.js';
import { mockHttpTransport } from '../../src/testing/index.js';

const retry: HttpMiddleware = async (request, next) => {
  const first = await next(request);
  return first.status === 503 ? next(request) : first;
};

test('releases the previous response before retrying an idempotent request', async () => {
  const cancel = jest.fn<() => void>();
  const send = jest.fn<() => HttpResponse>().mockImplementationOnce(() => ({
    status: 503,
    headers: new Headers(),
    body: new ReadableStream({ cancel }),
    raw: undefined,
  })).mockImplementationOnce(() => {
    expect(cancel).toHaveBeenCalledTimes(1);
    return {
      status: 204, headers: new Headers(), body: null, raw: undefined,
    };
  });
  const backend = host(http({ transport: mockHttpTransport(send), middleware: [retry] }));
  await expect(backend({ method: 'PUT', path: '/' })).resolves.toBeUndefined();
  expect(send).toHaveBeenCalledTimes(2);
  await backend.dispose();
});

test('requires permission to retry POST and a fresh stream to retry a streaming upload', async () => {
  const send = jest.fn(() => ({
    status: 503, headers: new Headers(), body: null, raw: undefined,
  }));
  const backend = host(http({ transport: mockHttpTransport(send), middleware: [retry] }));
  await expect(backend({ method: 'POST', path: '/' })).rejects.toMatchObject({
    kind: 'middleware', message: 'HTTP retry requires an idempotent method or explicit permission',
  });
  const upload = backend.endpoint({
    method: 'POST', path: '/', allowRetry: true, body: stream(),
  });
  await expect(upload(new ReadableStream())).rejects.toMatchObject({
    kind: 'middleware', message: 'HTTP retry requires a fresh request body stream',
  });
  expect(send).toHaveBeenCalledTimes(2);
  await backend.dispose();
});
