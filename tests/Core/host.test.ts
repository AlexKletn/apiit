import { expect, jest, test } from '@jest/globals';
import { host } from '../../src/lib.js';
import type { EndpointTypes, Executor } from '../../src/lib.js';

interface TestTypes extends EndpointTypes {
  readonly input: string;
  readonly output: string;
}

test('preserves a resolved result on cancellation and waits for async cleanup', async () => {
  let release = () => {};
  const cleanup = jest.fn(() => new Promise<void>((resolve) => { release = resolve; }));
  const dispose = jest.fn<() => void>();
  const executor: Executor<{ operation: string }, TestTypes> = {
    dispose,
    prepare() {
      return {
        execute(input, context) {
          context.onCleanup(cleanup);
          context.resolve(input.toUpperCase());
        },
      };
    },
  };
  const api = host(executor);
  const operation = api.endpoint({ operation: 'uppercase' });
  const execution = operation('hello');
  await expect(execution).resolves.toBe('HELLO');
  const closing = api.dispose();
  await expect(execution.completed).rejects.toMatchObject({ kind: 'cancelled' });
  expect(cleanup).toHaveBeenCalledTimes(1);
  expect(dispose).not.toHaveBeenCalled();
  expect(api.dispose()).toBe(closing);
  release();
  await closing;
  expect(dispose).toHaveBeenCalledTimes(1);
  await expect(execution).resolves.toBe('HELLO');
});

test('serializes terminal transitions requested by result observers', async () => {
  const executor: Executor<object, TestTypes> = {
    prepare: () => ({ execute: (input, context) => context.succeed(input) }),
  };
  const api = host(executor);
  const execution = api({}, 'value');
  execution.on('result', () => execution.cancel());
  await expect(execution.completed).resolves.toBeUndefined();
  expect(execution.state).toBe('completed');
});

test('publishes created to each observer before reentrant cancellation', async () => {
  const execute = jest.fn<() => void>();
  const executor: Executor<object, TestTypes> = { prepare: () => ({ execute }) };
  const api = host(executor);
  const observed: string[] = [];
  api.on('execution:created', (execution) => execution.cancel('observer'));
  api.on('execution:created', (execution) => observed.push(execution.state));
  api.on('execution:cancelled', (execution) => {
    observed.push(`${execution.state}:${execution.signal.aborted}`);
  });
  const execution = api({}, 'value');
  await expect(execution).rejects.toMatchObject({ kind: 'cancelled', cause: 'observer' });
  expect(observed).toEqual(['pending', 'cancelled:true']);
  expect(execute).not.toHaveBeenCalled();
});

test('runs middleware in onion order with an observation-only execution', async () => {
  const steps: string[] = [];
  let finishMiddleware = () => {};
  const middlewareFinished = new Promise<void>((resolve) => { finishMiddleware = resolve; });
  const executor: Executor<object, TestTypes> = {
    prepare: () => ({
      execute(input, context) {
        steps.push('executor');
        context.succeed(input);
      },
    }),
  };
  const api = host(executor, {
    middleware: [async ({ execution }, next) => {
      steps.push(`host before:${execution.state}:${'cancel' in execution}`);
      await next();
      steps.push(`host after:${execution.state}`);
      finishMiddleware();
    }],
  });
  const endpoint = api.endpoint({
    middleware: [async (_, next) => {
      steps.push('endpoint before');
      await next();
      steps.push('endpoint after');
    }],
  });
  await expect(endpoint('value')).resolves.toBe('value');
  await middlewareFinished;
  expect(steps).toEqual([
    'host before:running:false', 'endpoint before', 'executor', 'endpoint after', 'host after:completed',
  ]);
});

test('fails with timeout while aborting the executor signal and running cleanup', async () => {
  const cleanup = jest.fn<() => void>();
  const executor: Executor<object, TestTypes> = {
    prepare: () => ({
      execute(_input, context) {
        context.onCleanup(cleanup);
      },
    }),
  };
  const api = host(executor);
  const execution = api({}, 'value', { timeout: 0 });
  await expect(execution).rejects.toMatchObject({ kind: 'timeout' });
  await expect(execution.completed).rejects.toBe(execution.error);
  expect(execution.state).toBe('failed');
  expect(execution.signal.aborted).toBe(true);
  await api.dispose();
  expect(cleanup).toHaveBeenCalledTimes(1);
});

test('diagnoses observer and cleanup failures without changing the successful result', async () => {
  const cause: unknown = Object.create(null);
  const cleanupFailure = new Error('cleanup failure');
  const diagnostics = jest.fn(async () => { throw new Error('diagnostic consumer failed'); });
  const executor: Executor<object, TestTypes> = {
    prepare: () => ({
      execute(input, context) {
        context.onCleanup(async () => { throw cleanupFailure; });
        context.succeed(input);
      },
    }),
  };
  const api = host(executor, { diagnostics });
  const execution = api({}, 'value');
  execution.on('result', () => { throw cause; });
  await expect(execution).resolves.toBe('value');
  await execution.completed;
  await api.dispose();
  expect(diagnostics).toHaveBeenCalledTimes(2);
  expect(diagnostics).toHaveBeenCalledWith(expect.objectContaining({
    source: 'observer', cause, executionId: execution.id,
  }));
  expect(diagnostics).toHaveBeenCalledWith(expect.objectContaining({
    source: 'cleanup', cause: cleanupFailure, executionId: execution.id,
  }));
});

test('dispose waits for additional cleanup registered by a cleanup handler', async () => {
  let finishNested!: () => void;
  const nested = new Promise<void>((resolve) => { finishNested = resolve; });
  let startNested!: () => void;
  const nestedStarted = new Promise<void>((resolve) => { startNested = resolve; });
  const executor: Executor<object, TestTypes> = {
    prepare: () => ({
      execute(input, context) {
        context.onCleanup(async () => {
          await Promise.resolve();
          context.onCleanup(() => {
            startNested();
            return nested;
          });
        });
        context.succeed(input);
      },
    }),
  };
  const api = host(executor);
  await expect(api({}, 'value')).resolves.toBe('value');
  const disposal = api.dispose();
  await nestedStarted;
  await new Promise<void>((resolve) => { setImmediate(resolve); });
  expect(api.state).toBe('disposing');
  finishNested();
  await disposal;
  expect(api.state).toBe('disposed');
});

test('serializes Host events when a created observer starts another execution', async () => {
  const executor: Executor<object, TestTypes> = {
    prepare: () => ({ execute: (input, context) => context.succeed(input) }),
  };
  const api = host(executor);
  const received: string[] = [];
  let innerId: string | undefined;
  api.once('execution:created', (execution) => {
    received.push(`first:${execution.id}`);
    innerId = api({}, 'inner').id;
  });
  api.on('execution:created', (execution) => received.push(`all:${execution.id}`));
  const outer = api({}, 'outer');
  expect(received).toEqual([`first:${outer.id}`, `all:${outer.id}`, `all:${innerId}`]);
  await expect(outer).resolves.toBe('outer');
  await api.dispose();
});

test('keeps a nested execution pending until its creation event is delivered', async () => {
  const executor: Executor<object, TestTypes> = {
    prepare: () => ({ execute: (input, context) => context.succeed(input) }),
  };
  const api = host(executor);
  const received: string[] = [];
  api.once('execution:created', () => {
    const nested = api({}, 'nested');
    nested.cancel('caller');
  });
  api.on('execution:created', ({ id, state }) => received.push(`${id}:${state}`));
  api.on('execution:cancelled', ({ id, state, error }) => {
    received.push(`${id}:${state}:${error.cause}`);
  });

  const outer = api({}, 'outer');
  expect(received[0]).toBe(`${outer.id}:pending`);
  expect(received[1]).toMatch(/^\d+:pending$/);
  const [nestedId] = received[1].split(':');
  expect(nestedId).not.toBe(outer.id);
  expect(received[2]).toBe(`${nestedId}:cancelled:caller`);
  await expect(outer).resolves.toBe('outer');
  await api.dispose();
});

test('rejects invalid executor declarations synchronously', () => {
  expect(() => Reflect.apply(host, undefined, [{ prepare: true }]))
    .toThrow('Executor must provide a prepare function');
  expect(() => Reflect.apply(host, undefined, [{ prepare() {}, dispose: true }]))
    .toThrow('Executor dispose must be a function');
});

test('rejects an invalid signal and allows the Host to dispose', async () => {
  const execute = jest.fn<() => void>();
  const executor: Executor<object, TestTypes> = { prepare: () => ({ execute }) };
  const api = host(executor);
  const execution = Reflect.apply(api, undefined, [{}, 'value', { signal: {} }]);
  await expect(execution).rejects.toMatchObject({ kind: 'preparation' });
  await api.dispose();
  expect(api.state).toBe('disposed');
  expect(execute).not.toHaveBeenCalled();
});

test('releases the timer and a partially attached abort listener after setup fails', async () => {
  jest.useFakeTimers();
  try {
    const failure = new Error('signal subscription failed');
    const removeEventListener = jest.fn();
    const addEventListener = jest.fn<(_event: string, _handler: () => void) => void>(() => {
      throw failure;
    });
    const signal = { aborted: false, addEventListener, removeEventListener };
    const execute = jest.fn<() => void>();
    const executor: Executor<object, TestTypes> = { prepare: () => ({ execute }) };
    const api = host(executor);
    const execution = Reflect.apply(api, undefined, [{}, 'value', { signal, timeout: 100 }]);
    jest.runAllTicks();
    await expect(execution).rejects.toMatchObject({ kind: 'preparation', cause: failure });
    await api.dispose();
    expect(removeEventListener).toHaveBeenCalledWith('abort', addEventListener.mock.calls[0][1]);
    expect(jest.getTimerCount()).toBe(0);
    expect(execute).not.toHaveBeenCalled();
  } finally {
    jest.useRealTimers();
  }
});
