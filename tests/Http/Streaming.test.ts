import { expect, jest, test } from '@jest/globals';
import { host } from '../../src/index.js';
import {
  empty, http, ndjson, sse, stream,
} from '../../src/http/index.js';
import { fetchTransport } from '../../src/http/adapters/fetch/index.js';
import { mockHttpTransport } from '../../src/testing/index.js';

test('passes a streaming input to Fetch as a half-duplex request body', async () => {
  const encoder = new TextEncoder();
  const input = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode('first\n'));
      controller.enqueue(encoder.encode('second'));
      controller.close();
    },
  });
  const received: Request[] = [];
  const transport = fetchTransport(async (url, options) => {
    expect(options.body).toBe(input);
    expect(options).toMatchObject({ duplex: 'half' });
    const request = new Request(url, options);
    received.push(request);
    expect(await request.text()).toBe('first\nsecond');
    return new Response(null, { status: 204 });
  });
  const backend = host(http({ baseURL: 'https://example.test', transport }));
  const upload = backend.endpoint({
    method: 'POST', path: '/upload', body: stream(), response: empty(),
  });
  const execution = upload(input);
  await expect(execution).resolves.toBeUndefined();
  expect(received).toHaveLength(1);
  expect(received[0].method).toBe('POST');
  await backend.dispose();
});

test('decodes SSE across split CRLF and preserves event metadata', async () => {
  const transport = fetchTransport(async () => {
    const encoder = new TextEncoder();
    const chunks = ['id: 7\r', '\nevent: update\r\ndata: first\r\n', 'data: second\r\n\r', '\ndata: uncommitted'];
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)));
        controller.close();
      },
    });
    return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
  });
  const backend = host(http({ baseURL: 'https://example.test', transport }));
  const subscribe = backend.endpoint({
    method: 'GET', path: '/events', response: sse((event) => event),
  });
  const execution = subscribe();
  const received = [];
  const iterator = execution[Symbol.asyncIterator]();
  received.push((await iterator.next()).value);
  expect((await iterator.next()).done).toBe(true);
  await execution.completed;
  expect(received).toEqual([{ id: '7', event: 'update', data: 'first\nsecond' }]);
  await backend.dispose();
});

test('fails an oversized NDJSON record and releases an open source', async () => {
  const encoder = new TextEncoder();
  let cancelled = false;
  const backend = host(http({
    baseURL: 'https://example.test',
    transport: fetchTransport(async () => new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode('1234'));
        controller.enqueue(encoder.encode('5678'));
      },
      cancel() { cancelled = true; },
    }))),
  }));
  const response = ndjson<number>(JSON.parse, { maxRecordCodeUnits: 5 });
  const execution = backend({ method: 'GET', path: '/numbers', response });
  const reader = (await execution).getReader();
  await expect(reader.read()).rejects.toThrow('exceeds 5 UTF-16 code units');
  await expect(execution.completed).rejects.toMatchObject({ kind: 'decoding' });
  reader.releaseLock();
  await backend.dispose();
  expect(cancelled).toBe(true);
});

test('limits the joined SSE data even when all individual lines fit', async () => {
  const backend = host(http({
    baseURL: 'https://example.test',
    transport: fetchTransport(async () => new Response('data: aa\ndata: bb\ndata: cc\ndata: dd\n\n')),
  }));
  const response = sse((event) => event.data, { maxRecordCodeUnits: 8 });
  const execution = backend({ method: 'GET', path: '/events', response });
  const reader = (await execution).getReader();
  await expect(reader.read()).rejects.toThrow('exceeds 8 UTF-16 code units');
  await expect(execution.completed).rejects.toMatchObject({ kind: 'decoding' });
  reader.releaseLock();
  await backend.dispose();
});

test('decodes one NDJSON record per read even when a chunk contains several records', async () => {
  const decoded: string[] = [];
  const response = ndjson((line) => {
    decoded.push(line);
    return Number(line);
  });
  const backend = host(http({
    baseURL: 'https://example.test',
    transport: fetchTransport(async () => new Response('1\n2\n3\n')),
  }));
  const execution = backend({ method: 'GET', path: '/numbers', response });
  const reader = (await execution).getReader();
  expect(decoded).toEqual([]);
  await expect(reader.read()).resolves.toEqual({ value: 1, done: false });
  expect(decoded).toEqual(['1']);
  await reader.cancel('stop after first value');
  await expect(execution.completed).rejects.toMatchObject({ kind: 'cancelled' });
  expect(decoded).toEqual(['1']);
  reader.releaseLock();
  await backend.dispose();
});

test('calls the SSE mapper once per read even when a chunk contains several events', async () => {
  const decoded: string[] = [];
  const response = sse(({ data }) => {
    decoded.push(data);
    return data;
  });
  const backend = host(http({
    baseURL: 'https://example.test',
    transport: fetchTransport(async () => new Response('data: first\n\ndata: second\n\n')),
  }));
  const execution = backend({ method: 'GET', path: '/events', response });
  const reader = (await execution).getReader();
  await expect(reader.read()).resolves.toEqual({ value: 'first', done: false });
  expect(decoded).toEqual(['first']);
  await reader.cancel();
  await expect(execution.completed).rejects.toMatchObject({ kind: 'cancelled' });
  expect(decoded).toEqual(['first']);
  reader.releaseLock();
  await backend.dispose();
});

test('waits for asynchronous cancellation of the transport body during disposal', async () => {
  let startCancellation!: () => void;
  let finishCancellation!: () => void;
  const started = new Promise<void>((resolve) => { startCancellation = resolve; });
  const finished = new Promise<void>((resolve) => { finishCancellation = resolve; });
  const transport = fetchTransport(async () => new Response(new ReadableStream({
    cancel() {
      startCancellation();
      return finished;
    },
  })));
  const backend = host(http({ baseURL: 'https://example.test', transport }));
  const execution = backend({ method: 'GET', path: '/stream', response: stream() });
  await execution;
  const disposal = backend.dispose();
  await started;
  await expect(execution.completed).rejects.toMatchObject({ kind: 'cancelled' });
  expect(backend.state).toBe('disposing');
  finishCancellation();
  await disposal;
  expect(backend.state).toBe('disposed');
});

test('rejects a streamed request when the platform cannot construct it', async () => {
  const probe = jest.spyOn(globalThis, 'Request').mockImplementation(() => {
    throw new TypeError('request body streams are unavailable');
  });
  const fetcher = jest.fn<typeof fetch>();
  let transport: ReturnType<typeof fetchTransport>;
  try {
    transport = fetchTransport(fetcher);
  } finally {
    probe.mockRestore();
  }

  expect(transport.capabilities.requestStreaming).toBe(false);
  const backend = host(http({ baseURL: 'https://example.test', transport }));
  const upload = backend.endpoint({
    method: 'POST', path: '/upload', body: stream(), response: empty(),
  });
  await expect(upload(new ReadableStream())).rejects.toMatchObject({
    kind: 'encoding', message: 'HTTP transport does not support streaming requests',
  });
  expect(fetcher).not.toHaveBeenCalled();
  await backend.dispose();
});

test('validates a replacement request body before calling the transport', async () => {
  const send = jest.fn<() => never>();
  const transport = mockHttpTransport(send, { requestStreaming: false });
  const api = host(http({
    transport,
    middleware: [(request, next) => next({ ...request, body: new ReadableStream() })],
  }));
  await expect(api({ method: 'POST', path: '/' })).rejects.toMatchObject({
    message: 'HTTP transport does not support streaming requests',
  });
  expect(send).not.toHaveBeenCalled();
  await api.dispose();
});
