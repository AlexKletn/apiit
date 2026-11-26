import { expect, jest, test } from '@jest/globals';
import { ExecutionError, host } from '../../src/index.js';
import type { EndpointTypes, Executor } from '../../src/index.js';
import { iterateStream } from '../../src/streams/index.js';

interface DuplexTypes extends EndpointTypes {
  readonly input: void;
  readonly output: ReadableStream<number>;
  readonly execution: AsyncIterable<number> & { writable: WritableStream<number> };
}

type PreparedDuplex = ReturnType<Executor<object, DuplexTypes>['prepare']>;

test('exposes writable before the readable result and cleans up cancelled extensions', async () => {
  const cleanup = jest.fn<() => void>();
  const prepared = {
    extendExecution({ result }, _input, resources) {
      resources.onCleanup(cleanup);
      return {
        writable: new WritableStream<number>(),
        [Symbol.asyncIterator]: () => iterateStream(result),
      };
    },
    execute: jest.fn<PreparedDuplex['execute']>((_input, context) => {
      const body = new ReadableStream<number>({
        pull(controller) {
          controller.enqueue(42);
          controller.close();
          context.complete();
        },
      }, { highWaterMark: 0 });
      context.resolve(body);
    }),
  } satisfies PreparedDuplex;
  const executor: Executor<object, DuplexTypes> = { prepare: () => prepared };
  const api = host(executor);
  const endpoint = api.endpoint({});
  const cancelled = endpoint();
  expect(cancelled.writable).toBeInstanceOf(WritableStream);
  cancelled.cancel();
  await expect(cancelled).rejects.toMatchObject({ kind: 'cancelled' });
  expect(prepared.execute).not.toHaveBeenCalled();

  const execution = endpoint();
  expect(execution.state).toBe('pending');
  const writer = execution.writable.getWriter();
  await writer.close();
  await execution.result;
  expect(execution.state).toBe('running');
  const values: number[] = [];
  const iterator = execution[Symbol.asyncIterator]();
  values.push((await iterator.next()).value);
  expect((await iterator.next()).done).toBe(true);
  expect(values).toEqual([42]);
  await execution.completed;
  await api.dispose();
  expect(cleanup).toHaveBeenCalledTimes(2);
});

test('cleans up an extension that throws after acquiring a resource', async () => {
  const cleanup = jest.fn<() => void>();
  const execute = jest.fn<() => void>();
  const failure = new Error('extension initialization failed');
  const executor: Executor<object, DuplexTypes> = {
    prepare: () => ({
      execute,
      extendExecution(_execution, _input, resources) {
        resources.onCleanup(cleanup);
        throw failure;
      },
    }),
  };
  const api = host(executor);
  const execution = api.endpoint({})();
  await expect(execution).rejects.toMatchObject({ kind: 'preparation', cause: failure });
  await api.dispose();
  expect(execute).not.toHaveBeenCalled();
  expect(cleanup).toHaveBeenCalledTimes(1);
});

test('isolates reserved event publications from protocol events and state changes', async () => {
  interface CustomTypes extends EndpointTypes {
    readonly input: void;
    readonly output: number;
    readonly events: { state: number; progress: number };
  }

  const diagnostics = jest.fn();
  const executor: Executor<object, CustomTypes> = {
    prepare: () => ({
      execute(_input, context) {
        // Simulates a JavaScript executor bypassing the reserved-key type check.
        context.emit('state' as 'progress', 99);
        context.emit('progress', 1);
        context.succeed(42);
      },
    }),
  };
  const api = host(executor, { diagnostics });
  const execution = api({});
  const seen: string[] = [];
  execution.on('state', ({ current }) => seen.push(current));
  execution.on('progress', (value) => seen.push(String(value)));
  await expect(execution).resolves.toBe(42);
  expect(seen).toEqual(['running', '1', 'completed']);
  expect(diagnostics).toHaveBeenCalledTimes(1);
  expect(diagnostics).toHaveBeenCalledWith(expect.objectContaining({
    source: 'executor', message: 'Reserved execution event: state',
  }));
  await api.dispose();
});

test('tracks resources acquired before reentrant Host disposal during extension setup', async () => {
  let finishCleanup!: () => void;
  const cleanup = new Promise<void>((resolve) => { finishCleanup = resolve; });
  const disposeExecutor = jest.fn<() => void>();
  const execute = jest.fn<() => void>();
  let disposeHost!: () => Promise<void>;
  const executor: Executor<object, DuplexTypes> = {
    dispose: disposeExecutor,
    prepare: () => ({
      execute,
      extendExecution({ result }, _input, resources) {
        resources.onCleanup(() => cleanup);
        disposeHost();
        return {
          writable: new WritableStream<number>(),
          [Symbol.asyncIterator]: () => iterateStream(result),
        };
      },
    }),
  };
  const api = host(executor);
  disposeHost = api.dispose;
  const execution = api.endpoint({})();
  const disposal = api.dispose();
  await expect(execution).rejects.toMatchObject({ kind: 'cancelled' });
  expect(execute).not.toHaveBeenCalled();
  expect(disposeExecutor).not.toHaveBeenCalled();
  expect(api.state).toBe('disposing');
  finishCleanup();
  await disposal;
  expect(disposeExecutor).toHaveBeenCalledTimes(1);
});

test('associates a forwarded failure with the current execution and preserves its cause', async () => {
  const source = new ExecutionError('transport', 'previous-execution', new Error('offline'));
  interface ForwardedTypes extends EndpointTypes {
    readonly input: void;
  }
  const executor: Executor<object, ForwardedTypes> = {
    prepare: () => ({ execute: (_input, context) => context.fail(source) }),
  };
  const api = host(executor);
  const execution = api({});
  await expect(execution).rejects.toMatchObject({
    executionId: execution.id, kind: 'transport', cause: source,
  });
  expect(execution.error).not.toBe(source);
  expect(execution.state).toBe('failed');
  await api.dispose();
});

test('reports a failing protocol error guard and preserves the original failure', async () => {
  class ProtocolFailure extends ExecutionError<'protocol'> {}

  interface GuardedTypes extends EndpointTypes {
    readonly input: void;
    readonly output: void;
    readonly error: ProtocolFailure;
  }

  const guardFailure = new Error('guard failed');
  const failure = new Error('protocol rejected the request');
  const diagnostics = jest.fn();
  const executor: Executor<object, GuardedTypes> = {
    prepare: () => ({
      isProtocolError(_error): _error is ProtocolFailure { throw guardFailure; },
      execute(_input, context) {
        context.fail(new ProtocolFailure('protocol', context.id, failure));
      },
    }),
  };
  const api = host(executor, { diagnostics });
  const execution = api({});
  await expect(execution).rejects.toMatchObject({
    kind: 'internal',
    cause: expect.objectContaining({ cause: failure }),
  });
  expect(diagnostics).toHaveBeenCalledWith(expect.objectContaining({
    source: 'executor', cause: guardFailure, executionId: execution.id,
  }));
  await api.dispose();
});
