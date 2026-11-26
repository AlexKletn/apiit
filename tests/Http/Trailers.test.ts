import { expect, test } from '@jest/globals';
import { host } from '../../src/index.js';
import { http, text } from '../../src/http/index.js';
import { mockHttpTransport } from '../../src/testing/index.js';

const definition = {
  method: 'GET', path: '/report', response: text(), trailers: true,
} as const;

test('rejects a trailers declaration for the default Fetch transport', () => {
  expect(() => host(http()).endpoint(definition)).toThrow('HTTP transport does not support trailers');
});

test('publishes the result before trailers and waits for them before completing', async () => {
  let finish!: (headers: Headers) => void;
  const trailers = new Promise<Headers>((resolve) => { finish = resolve; });
  const transport = mockHttpTransport((request) => {
    expect(request.trailers).toBe(true);
    const response = new Response('report');
    return {
      status: 200, headers: response.headers, body: response.body, raw: response, trailers,
    };
  }, { trailers: true });
  const backend = host(http({ transport }));
  const execution = backend(definition);
  const headers: Promise<Headers> = execution.trailers;
  await expect(execution).resolves.toBe('report');
  expect(execution.state).toBe('running');
  finish(new Headers({ 'x-report-id': '42' }));
  expect((await headers).get('x-report-id')).toBe('42');
  await execution.completed;
  await backend.dispose();
});

test('rejects the trailers promise if the execution is cancelled before dispatch', async () => {
  const transport = mockHttpTransport(
    () => { throw new Error('must not dispatch'); },
    { trailers: true },
  );
  const backend = host(http({ transport }));
  const execution = backend(definition);
  execution.cancel();
  await expect(execution.trailers).rejects.toMatchObject({ kind: 'cancelled' });
  await backend.dispose();
});
