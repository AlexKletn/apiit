import { expect, jest, test } from '@jest/globals';
import { host } from '../../src/index.js';
import type { EndpointTypes, Executor, Middleware } from '../../src/index.js';

interface TestTypes extends EndpointTypes {
  readonly input: string;
  readonly output: string;
}

test('retains the middleware snapshot and isolates symbol metadata across calls', async () => {
  const key = Symbol('request');
  const maps: Map<PropertyKey, unknown>[] = [];
  const executor: Executor<object, TestTypes> = {
    prepare: () => ({
      execute(input, context) {
        const { metadata } = context;
        maps.push(metadata);
        context.succeed(`${input}:${metadata.get(key) ?? 'absent'}`);
      },
    }),
  };
  const api = host(executor);
  const endpoint = api.endpoint({});
  const remove = api.use(async ({ metadata }, next) => {
    metadata.set(key, 'registered');
    await next();
  });

  const first = endpoint('first');
  remove();
  remove();
  const second = endpoint('second');

  await expect(first).resolves.toBe('first:registered');
  await expect(second).resolves.toBe('second:absent');
  expect(maps).toHaveLength(2);
  expect(maps[0]).not.toBe(maps[1]);
  await api.dispose();
});

const invalidMiddleware: Array<[string, Middleware, number]> = [
  ['Middleware returned without calling next()', () => {}, 0],
  ['Middleware next() must be called once', async (_, next) => {
    await next();
    await next();
  }, 1],
];

test.each(invalidMiddleware)('fails an active execution with %s', async (message, middleware, calls) => {
  const execute = jest.fn<() => void>();
  const executor: Executor<object, TestTypes> = { prepare: () => ({ execute }) };
  const api = host(executor, { middleware: [middleware] });
  const execution = api({}, 'value');

  await expect(execution).rejects.toMatchObject({ kind: 'middleware', message });
  await expect(execution.completed).rejects.toBe(execution.error);
  expect(execute).toHaveBeenCalledTimes(calls);
  await api.dispose();
});
