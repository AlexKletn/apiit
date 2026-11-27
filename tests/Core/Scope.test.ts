import { expect, jest, test } from '@jest/globals';
import {
  host, type EndpointTypes, type Execution, type Executor,
} from '../../src/index.js';

interface TestTypes extends EndpointTypes {
  readonly input: string;
  readonly output: string;
}

test('tracks executions in all branches and releases the shared executor after cleanup', async () => {
  let finishCleanup!: () => void;
  const cleanup = new Promise<void>((resolve) => { finishCleanup = resolve; });
  const dispose = jest.fn<() => void>();
  const executor: Executor<object, TestTypes> = {
    dispose,
    prepare: () => ({
      execute(input, context) {
        context.onCleanup(() => cleanup);
        context.resolve(input);
      },
    }),
  };
  const api = host(executor);
  const created: Execution<unknown>[] = [];
  api.on('execution:created', (execution) => { created.push(execution); });
  const first = api.scope({}).scope({});
  const second = api.scope({});
  const endpoint = first.endpoint({ metadata: { branch: 'one' } });
  const one = endpoint('one');
  const two = second({}, 'two');
  await expect(Promise.all([one, two])).resolves.toEqual(['one', 'two']);
  expect(created).toEqual([one, two]);
  expect(endpoint.host).toBe(api);
  expect(endpoint.metadata).toEqual({ branch: 'one' });
  expect(Object.isFrozen(first)).toBe(true);

  const closing = api.dispose();
  expect(api.dispose()).toBe(closing);
  expect(() => first.scope({})).toThrow('Host is not active');
  expect(() => second.endpoint({})).toThrow('Host is not active');
  await expect(endpoint('late').completed).rejects.toMatchObject({ kind: 'preparation' });
  await expect(Promise.allSettled([one.completed, two.completed])).resolves.toEqual([
    expect.objectContaining({ status: 'rejected' }),
    expect.objectContaining({ status: 'rejected' }),
  ]);
  expect(one.state).toBe('cancelled');
  expect(two.state).toBe('cancelled');
  expect(dispose).not.toHaveBeenCalled();
  finishCleanup();
  await closing;
  expect(dispose).toHaveBeenCalledTimes(1);
  await expect(second({}, 'late')).rejects.toMatchObject({ kind: 'preparation' });
});
