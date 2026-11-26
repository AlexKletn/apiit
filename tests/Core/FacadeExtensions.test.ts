import { expect, jest, test } from '@jest/globals';
import { host } from '../../src/index.js';
import type { EndpointTypes, Executor } from '../../src/index.js';

interface BasicTypes extends EndpointTypes {
  readonly input: void;
  readonly output: void;
}

test('rejects a reserved Host extension before exposing the facade', () => {
  const executor: Executor<object, BasicTypes, { dispose: string }> = {
    extensions: { dispose: 'invalid' },
    prepare: () => ({ execute() {} }),
  };
  expect(() => host(executor)).toThrow('Reserved property: dispose');
});

test('rejects a thenable extension on Endpoint declarations and direct calls', async () => {
  const execute = jest.fn<() => void>();
  const executor: Executor<object, BasicTypes> = {
    prepare: () => ({ execute, extensions: { then() {} } }),
  };
  const api = host(executor);
  expect(() => api.endpoint({})).toThrow('Reserved property: then');
  await expect(api({})).rejects.toMatchObject({ kind: 'preparation' });
  expect(execute).not.toHaveBeenCalled();
  await api.dispose();
});

test('preserves core Execution methods when an extension collides', async () => {
  const execute = jest.fn<() => void>();
  const cleanup = jest.fn<() => void>();
  const executor: Executor<object, BasicTypes> = {
    prepare: () => ({
      execute,
      extendExecution(_observation, _input, resources) {
        resources.onCleanup(cleanup);
        return { then() {} };
      },
    }),
  };
  const api = host(executor);
  const execution = api.endpoint({})();
  await expect(execution).rejects.toMatchObject({
    kind: 'preparation', message: 'Reserved property: then',
  });
  await api.dispose();
  expect(cleanup).toHaveBeenCalledTimes(1);
  expect(execute).not.toHaveBeenCalled();
});
