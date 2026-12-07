import type { Execution } from '../execution/execution.js';

/** Per-call context passed to core middleware. */
export interface Invocation {
  readonly execution: Readonly<Pick<Execution<unknown>,
  'id' | 'state' | 'signal' | 'error' | 'result' | 'completed' | 'on' | 'off' | 'once'
  >>;
  readonly metadata: Map<PropertyKey, unknown>;
}

/** Wraps an invocation and can perform work before or after calling the next handler. */
export type Middleware = (context: Invocation, next: () => Promise<void>) => void | Promise<void>;

export async function composeMiddleware(
  chain: readonly Middleware[],
  execution: Execution<unknown>,
  metadata: Map<PropertyKey, unknown>,
  execute: () => void | Promise<void>,
) {
  const context: Invocation = Object.freeze({
    execution: Object.freeze({
      id: execution.id,
      get state() { return execution.state; },
      get error() { return execution.error; },
      signal: execution.signal,
      result: execution.result,
      completed: execution.completed,
      on: execution.on,
      off: execution.off,
      once: execution.once,
    }),
    metadata,
  });

  async function run(index: number): Promise<void> {
    if (context.execution.signal.aborted) return;
    const middleware = chain[index];
    if (!middleware) {
      await execute();
      return;
    }
    let advanced = false;
    let returned = false;
    let downstream: Promise<void> | undefined;
    try {
      await middleware(context, () => {
        if (advanced || returned) throw new Error('Middleware next() must be called once');
        advanced = true;
        downstream = run(index + 1);
        downstream.catch(() => {});
        return downstream;
      });
    } finally {
      returned = true;
    }
    const { state } = context.execution;
    if (!advanced && (state === 'pending' || state === 'running')) {
      throw new Error('Middleware returned without calling next()');
    }
    await downstream;
  }

  await run(0);
}
