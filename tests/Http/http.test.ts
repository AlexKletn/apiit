import {
  expect, jest, test,
} from '@jest/globals';
import { host } from '../../src/lib.js';
import {
  boolean, http, HttpResponse, isHttpError, json, ndjson, optional, raw,
} from '../../src/http/index.js';
import { mockHttpTransport } from '../../src/testing/index.js';

test('declares callable endpoints and splits one input across the HTTP request', async () => {
  const transport = mockHttpTransport((request) => {
    expect(request.url).toBe('/api/users/a%2Fb?notify=false');
    expect(request.headers.get('x-trace')).toBe('0');
    expect(request.body).toBe('{"name":"Alex"}');
    const response = new Response('{"name":"Alex"}');
    return {
      status: 200, headers: response.headers, body: response.body, raw: response,
    };
  });
  const backend = host(http({ baseURL: '/api', transport }));
  const update = backend.endpoint({
    method: 'PATCH',
    path: '/users/:id',
    query: { notify: true },
    headerParams: { trace: 'x-trace' },
    body: json<{ name: string }>(),
    response: json<{ name: string }>(),
  });
  const result: { name: string } = await update({
    id: 'a/b', notify: false, trace: 0, name: 'Alex',
  });
  expect(result.name).toBe('Alex');
});

test('returns a stream before completion and cancels the reader on early exit', async () => {
  const cancel = jest.fn<() => void>();
  const transport = mockHttpTransport(() => ({
    status: 200,
    headers: new Headers(),
    raw: undefined,
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('1\n2\n'));
      },
      cancel,
    }),
  }));
  const backend = host(http({ transport }));
  const execution = backend({ method: 'GET', path: '/', response: ndjson<number>() });
  expect(await execution).toBeInstanceOf(ReadableStream);
  expect(execution.state).toBe('running');
  const items: number[] = [];
  const iterator = execution[Symbol.asyncIterator]();
  items.push((await iterator.next()).value);
  await iterator.return?.();
  expect(items).toEqual([1]);
  await expect(execution.completed).rejects.toMatchObject({ kind: 'cancelled' });
  await backend.dispose();
  expect(cancel).toHaveBeenCalledTimes(1);
});

test('snapshots middleware, cancels before dispatch and waits for cleanup during dispose', async () => {
  const send = jest.fn(() => ({
    status: 200, headers: new Headers(), body: null, raw: undefined,
  }));
  const middleware = jest.fn();
  const backend = host(http({ transport: mockHttpTransport(send) }));
  const unregister = backend.use(async (_, next) => {
    middleware();
    await next();
  });
  const first = backend({ method: 'GET', path: '/' });
  unregister();
  first.cancel();
  await expect(first).rejects.toMatchObject({ kind: 'cancelled' });
  expect(middleware).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
  await backend.dispose();
  expect(backend.state).toBe('disposed');
});

test('reports declaration errors through Execution for direct calls', async () => {
  const backend = host(http());
  const invalid = { method: 'GET', path: '/', body: json<object>() };
  expect(() => backend.endpoint(invalid)).toThrow('GET cannot have a body');
  await expect(backend(invalid, {})).rejects.toMatchObject({ kind: 'preparation' });
});

test('transfers an unread raw Fetch body to the caller', async () => {
  const response = new Response('{"value":42}');
  const transport = mockHttpTransport(() => ({
    status: 200, headers: response.headers, body: response.body, raw: response,
  }));
  const backend = host(http({ transport }));
  const execution = backend({ method: 'GET', path: '/', response: raw() });
  expect(await execution).toBe(response);
  expect(response.bodyUsed).toBe(false);
  await expect(response.json()).resolves.toEqual({ value: 42 });
  await execution.completed;
});

test('compiles path segments and leaves query and fragment literals intact', async () => {
  const send = jest.fn(() => ({
    status: 204, headers: new Headers(), body: null, raw: undefined,
  }));
  const backend = host(http({ transport: mockHttpTransport(send) }));
  const get = backend.endpoint({
    method: 'GET',
    path: '/:some-id/users/:some-id?literal=:value#section:marker',
    query: { filters: 'filter' },
  });
  expect(get.buildUrl({ 'some-id': 'a/b', filters: [false, 0, ''] })).toBe(
    '/a%2Fb/users/a%2Fb?literal=:value&filter=false&filter=0&filter=#section:marker',
  );
  await expect(get({ 'some-id': '..' })).rejects.toMatchObject({ kind: 'encoding' });
  expect(send).not.toHaveBeenCalled();
});

test('rejects ambiguous wire names during preparation', () => {
  const backend = host(http());
  expect(() => backend.endpoint({
    method: 'POST', path: '/', query: { first: 'value', second: 'value' },
  })).toThrow('Conflicting HTTP parameter names');
  expect(() => backend.endpoint({
    method: 'POST', path: '/', headerParams: { first: 'X-Trace', second: 'x-trace' },
  })).toThrow('Conflicting HTTP parameter names');
});

test('releases an unread response body when a custom codec fails', async () => {
  const cancel = jest.fn<() => void>();
  const failure = new Error('invalid payload');
  const transport = mockHttpTransport(() => ({
    status: 200,
    headers: new Headers(),
    raw: undefined,
    body: new ReadableStream({ cancel }),
  }));
  const backend = host(http({ transport }));
  const execution = backend({
    method: 'GET',
    path: '/',
    response: { decode() { throw failure; } },
  });
  await expect(execution).rejects.toMatchObject({ kind: 'decoding', cause: failure });
  await backend.dispose();
  expect(cancel).toHaveBeenCalledWith(failure);
});

test('rejects a streaming declaration when the transport cannot stream responses', () => {
  const transport = mockHttpTransport(
    () => { throw new Error('must not send'); },
    { responseStreaming: false },
  );
  const backend = host(http({ transport }));
  expect(() => backend.endpoint({
    method: 'GET', path: '/', response: ndjson<number>(),
  })).toThrow('HTTP transport does not support streaming responses');
});

test('classifies a malformed streaming codec result as a decoding error', async () => {
  const invalidStream = 42 as unknown as ReadableStream<number>;
  const transport = mockHttpTransport(() => ({
    status: 200, headers: new Headers(), body: null, raw: undefined,
  }));
  const backend = host(http({ transport }));
  const execution = backend({
    method: 'GET', path: '/', response: { streaming: true, decode: () => invalidStream },
  });
  await expect(execution).rejects.toMatchObject({ kind: 'decoding' });
  await expect(execution.completed).rejects.toMatchObject({ kind: 'decoding' });
});

test('dispose waits for the body of a response returned after cancellation', async () => {
  let deliver!: (response: HttpResponse) => void;
  const lateResponse = new Promise<HttpResponse>((resolve) => { deliver = resolve; });
  let started!: () => void;
  const sendStarted = new Promise<void>((resolve) => { started = resolve; });
  const transport = mockHttpTransport(() => {
    started();
    return lateResponse;
  });
  const cancel = jest.fn<() => void>();
  const backend = host(http({ transport }));
  const execution = backend({ method: 'GET', path: '/' });
  await sendStarted;
  const disposal = backend.dispose();
  await expect(execution).rejects.toMatchObject({ kind: 'cancelled' });
  expect(backend.state).toBe('disposing');
  deliver({
    status: 200,
    headers: new Headers(),
    body: new ReadableStream({ cancel }),
    raw: undefined,
  });
  await disposal;
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(backend.state).toBe('disposed');
});

test('captures nested endpoint declaration data without freezing caller-owned objects', async () => {
  const transport = mockHttpTransport((request) => {
    expect(request.url).toBe('/?original=42');
    const response = new Response('42');
    return {
      status: 200, headers: response.headers, body: response.body, raw: response,
    };
  });
  const backend = host(http({ transport }));
  const query = { id: 'original' };
  const response = { decode: () => 42 };
  const endpoint = backend.endpoint({
    method: 'GET', path: '/', query, response,
  });
  query.id = 'changed';
  response.decode = () => 0;

  expect(endpoint.definition.query.id).toBe('original');
  expect(Object.isFrozen(endpoint.definition.query)).toBe(true);
  await expect(endpoint({ id: 42 })).resolves.toBe(42);
});

test('validates declared query fields and preserves optional boolean values', async () => {
  const backend = host(http());
  const get = backend.endpoint({
    method: 'GET',
    path: '/',
    query: { visible: boolean('is-visible'), notify: optional(boolean()) },
  });
  expect(get.buildUrl({ visible: false })).toBe('/?is-visible=false');
  expect(get.buildUrl({ visible: true, notify: false })).toBe('/?is-visible=true&notify=false');
  expect(() => Reflect.apply(get.buildUrl, undefined, []))
    .toThrow('Invalid or missing query parameter: visible');
  const untyped = { visible: 'false' } as unknown as { visible: boolean };
  await expect(get(untyped)).rejects.toMatchObject({ kind: 'encoding' });
});

test('selects a body field independently from path, query, and its codec', async () => {
  const transport = mockHttpTransport((request) => {
    expect(request.url).toBe('/users/42?notify=false');
    expect(request.body).toBe('[{"name":"Alex"}]');
    return {
      status: 204, headers: new Headers(), body: null, raw: undefined,
    };
  });
  const backend = host(http({ transport }));
  const batch = backend.endpoint({
    method: 'POST',
    path: '/users/:id',
    query: { notify: optional(boolean()) },
    bodyFrom: { field: 'items' },
    body: json<Array<{ name: string }>>(),
  });
  await batch({ id: 42, notify: false, items: [{ name: 'Alex' }] });
});

test('can explicitly encode the whole input and rejects competing body declarations', async () => {
  const transport = mockHttpTransport((request) => {
    expect(request.url).toBe('/users/42');
    expect(request.body).toBe('{"id":42,"name":"Alex"}');
    return {
      status: 204, headers: new Headers(), body: null, raw: undefined,
    };
  });
  const backend = host(http({ transport }));
  const update = backend.endpoint({
    method: 'PATCH', path: '/users/:id', bodyFrom: 'input', body: json<{ name: string }>(),
  });
  await update({ id: 42, name: 'Alex' });
  expect(() => backend.endpoint({
    method: 'PATCH', path: '/users/:id', bodyFrom: { field: 'id' },
  })).toThrow('Conflicting HTTP body field');
  expect(() => backend.endpoint({
    method: 'PATCH', path: '/', bodyFrom: 'input', select: () => ({}),
  })).toThrow('Choose one HTTP body source');
});

test('retains the HTTP status and cause when its error body cannot be read', async () => {
  const failure = new Error('response interrupted');
  const headers = new Headers({ 'x-request-id': 'abc' });
  const transport = mockHttpTransport(() => ({
    status: 503,
    headers,
    raw: undefined,
    body: new ReadableStream({
      start(controller) { controller.error(failure); },
    }),
  }));
  const backend = host(http({ transport }));
  const execution = backend({ method: 'GET', path: '/' });
  await expect(execution).rejects.toMatchObject({
    kind: 'protocol', status: 503, cause: failure, data: undefined,
  });
  const { error } = execution;
  expect(isHttpError(error)).toBe(true);
  if (isHttpError(error)) expect(error.headers.get('x-request-id')).toBe('abc');
});

test('only disposes a transport whose ownership was transferred to its Host', async () => {
  const dispose = jest.fn<() => void>();
  const transport = {
    ...mockHttpTransport(() => ({
      status: 204, headers: new Headers(), body: null, raw: undefined,
    })),
    dispose,
  };
  const first = host(http({ transport }));
  const second = host(http({ transport }));
  await first.dispose();
  await second({ method: 'GET', path: '/' });
  await second.dispose();
  expect(dispose).not.toHaveBeenCalled();

  const owner = host(http({ transport, transportOwnership: 'host' }));
  await owner({ method: 'GET', path: '/' });
  await Promise.all([owner.dispose(), owner.dispose()]);
  expect(dispose).toHaveBeenCalledTimes(1);
});

test('preserves and distinguishes middleware and transport failures', async () => {
  const transportFailure = new Error('offline');
  const middlewareFailure = new Error('token refresh failed');
  const transport = mockHttpTransport(() => { throw transportFailure; });
  const forwarded = host(http({
    transport,
    middleware: [async (request, next) => {
      try {
        return await next(request);
      } catch (cause) {
        expect(cause).toBe(transportFailure);
        throw cause;
      }
    }],
  }));
  await expect(forwarded({ method: 'GET', path: '/' })).rejects.toMatchObject({
    kind: 'transport', cause: transportFailure,
  });

  const failed = host(http({
    transport,
    middleware: [async () => { throw middlewareFailure; }],
  }));
  await expect(failed({ method: 'GET', path: '/' })).rejects.toMatchObject({
    kind: 'middleware', cause: middlewareFailure,
  });
});

test('releases discarded middleware responses and preserves the selected body', async () => {
  const cancel = jest.fn<() => void>();
  const transport = mockHttpTransport(() => ({
    status: 200,
    headers: new Headers(),
    raw: undefined,
    body: new ReadableStream({ cancel }),
  }));
  const backend = host(http({
    transport,
    middleware: [async (request, next) => {
      await next(request);
      const response = new Response('42');
      return {
        status: 200, headers: response.headers, body: response.body, raw: response,
      };
    }],
  }));
  await expect(backend({ method: 'GET', path: '/', response: json<number>() })).resolves.toBe(42);
  await backend.dispose();
  expect(cancel).toHaveBeenCalledTimes(1);
});

test('combines selected data with required path and query inputs', async () => {
  const transport = mockHttpTransport((request) => {
    expect(request.url).toBe('/users/42?active=false');
    expect(request.body).toBe('{"name":"Alex"}');
    return {
      status: 204, headers: new Headers(), body: null, raw: undefined,
    };
  });
  const backend = host(http({ transport }));
  const select = backend.endpoint({
    method: 'POST',
    path: '/users/:id',
    query: { active: boolean() },
    select: ({ name }: { name: string }) => ({ name }),
  });
  await expect(select({ id: '42', name: 'Alex', active: false })).resolves.toBeUndefined();
  await backend.dispose();
});

test('keeps transport cancellation connected when middleware replaces the signal', async () => {
  const replacement = new AbortController();
  let start!: () => void;
  const started = new Promise<void>((resolve) => { start = resolve; });
  let stopped = false;
  const transport = mockHttpTransport((request) => new Promise<never>((_, reject) => {
    request.signal.addEventListener('abort', () => {
      stopped = true;
      reject(request.signal.reason);
    }, { once: true });
    start();
  }));
  const backend = host(http({
    transport,
    middleware: [(request, next) => next({ ...request, signal: replacement.signal })],
  }));
  const execution = backend({ method: 'GET', path: '/' });
  await started;
  await backend.dispose();
  await expect(execution).rejects.toMatchObject({ kind: 'cancelled' });
  expect(stopped).toBe(true);
  expect(replacement.signal.aborted).toBe(false);
});

test('rejects malformed query and header declarations during endpoint preparation', () => {
  const backend = host(http());
  expect(() => Reflect.apply(backend.endpoint, undefined, [{
    method: 'GET', path: '/', query: { q: {} },
  }])).toThrow('Invalid query declaration: q');
  expect(() => backend.endpoint({
    method: 'GET', path: '/', headerParams: { id: 'invalid header' },
  })).toThrow('Invalid header declaration: id');
});

test('rejects unsupported header values before sending the request', async () => {
  const send = jest.fn<() => never>();
  const backend = host(http({ transport: mockHttpTransport(send) }));
  const endpoint = backend.endpoint({
    method: 'GET', path: '/', headerParams: { id: 'x-id' },
  });
  const execution = Reflect.apply(endpoint, undefined, [{ id: {} }]);
  await expect(execution).rejects.toMatchObject({
    kind: 'encoding', message: 'Invalid header parameter: id',
  });
  expect(send).not.toHaveBeenCalled();
  await backend.dispose();
});
