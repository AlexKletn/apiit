import { expect, test } from '@jest/globals';
import { host } from '../../src/index.js';
import { http, stream } from '../../src/http/index.js';
import { mockHttpTransport } from '../../src/testing/index.js';

const definition = {
  method: 'POST',
  path: '/exchange',
  fullDuplex: true,
  body: stream(),
  response: stream(),
} as const;

test('rejects a full-duplex endpoint with the default Fetch adapter', () => {
  const backend = host(http());
  expect(() => backend.endpoint(definition)).toThrow('HTTP transport does not support full duplex');
});

test('waits for upload completion even when the response stream closes first', async () => {
  let finishUpload!: () => void;
  const requestCompleted = new Promise<void>((resolve) => { finishUpload = resolve; });
  const transport = mockHttpTransport((request) => {
    expect(request.fullDuplex).toBe(true);
    expect(request.body).toBeInstanceOf(ReadableStream);
    const response = new Response('reply');
    return {
      status: 200,
      headers: response.headers,
      body: response.body,
      raw: response,
      requestCompleted,
    };
  }, { fullDuplex: true });
  const backend = host(http({ transport }));
  const execution = backend.endpoint(definition)(new ReadableStream());
  const output = await execution;
  expect(await new Response(output).text()).toBe('reply');
  expect(execution.state).toBe('running');
  finishUpload();
  await execution.completed;
  expect(execution.state).toBe('completed');
  await backend.dispose();
});

test('propagates a failed upload to the open download and aborts the transport', async () => {
  let rejectUpload!: (cause: unknown) => void;
  const requestCompleted = new Promise<void>((_, reject) => { rejectUpload = reject; });
  let signal!: AbortSignal;
  const transport = mockHttpTransport((request) => {
    signal = request.signal;
    return {
      status: 200,
      headers: new Headers(),
      body: new ReadableStream<Uint8Array>(),
      raw: undefined,
      requestCompleted,
    };
  }, { fullDuplex: true });
  const backend = host(http({ transport }));
  const execution = backend.endpoint(definition)(new ReadableStream());
  const reader = (await execution).getReader();
  const failure = new Error('upload interrupted');
  rejectUpload(failure);
  await expect(execution.completed).rejects.toMatchObject({ kind: 'transport', cause: failure });
  await expect(reader.read()).rejects.toBe(failure);
  expect(signal.reason).toBe(failure);
  reader.releaseLock();
  await backend.dispose();
});
