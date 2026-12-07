import { attachExecutionControls } from '../execution/execution-controls.js';
import { extendFacade } from '../endpoint/extend-facade.js';
import {
  DefinitionOptions, EndpointFactory, Operation,
} from '../endpoint/endpoint.js';
import {
  createExecution, Execution, ExecutionOptions, ExecutionState,
} from '../execution/execution.js';
import { createEvents, Subscriber } from '../events/events.js';
import { createPublicationQueue } from '../events/publication-queue.js';
import {
  Contract, EndpointTypes, Executor, InvocationArgs,
} from '../executor/executor.js';

import type { Middleware } from '../middleware/middleware.js';
import { InvocationPreparation, runExecution } from '../execution/run-execution.js';

import type { ScopeFactory } from '../scope/scope.js';
import { createScopeContext } from '../scope/create-scope-context.js';
import type { CoreScopeTypes, ScopeTypes } from '../scope/scope-composition.js';

/** Lifecycle stage of a Host, including disposal while active executions settle. */
export type HostState = 'active' | 'disposing' | 'disposed';

/** A failure reported by an observer, cleanup handler, or executor. */
export interface Diagnostic {
  readonly severity: 'error';
  readonly source: 'observer' | 'cleanup' | 'executor';
  readonly code: string;
  readonly message: string;
  readonly cause: unknown;
  readonly executionId?: string;
}

/** Shared invocation middleware and diagnostic handling for a Host. */
export interface HostOptions {
  readonly middleware?: readonly Middleware[];
  readonly diagnostics?: (diagnostic: Diagnostic) => unknown;
}

type Outcome = Extract<ExecutionState, 'completed' | 'failed' | 'cancelled'>;

/** Host lifecycle events and invocation events across the Host and its scopes. */
export type HostEvents = Record<`execution:${'created' | 'completed' | 'failed' | 'cancelled'}`, Execution<unknown>> & {
  state: { previous: HostState; current: HostState };
};

/** Owns a protocol executor and the lifecycle of the endpoints and scopes created through it. */
export type Host<
  D extends object, F extends EndpointTypes, X extends object,
  S extends ScopeTypes = CoreScopeTypes<D>,
> = {
  <const T extends D & DefinitionOptions>(
    definition: T & Contract<F, T>['validation'],
    ...args: InvocationArgs<Contract<F, T>['input']>
  ): Operation<Contract<F, T>>;
  readonly endpoint: EndpointFactory<D, F, X, Host<D, F, X, S>>;
  readonly scope: ScopeFactory<F, S, unknown, Host<D, F, X, S>>;
  readonly executor: Executor<D, F, X, S>;
  readonly options: HostOptions;
  readonly state: HostState;
  dispose(): Promise<void>;
  use(middleware: Middleware): () => void;
} & Subscriber<HostEvents> & Readonly<X>;

function diagnosticMessage(cause: unknown): string {
  if (cause instanceof Error) return cause.message;
  if (typeof cause === 'string') return cause;
  return 'Unhandled execution diagnostic';
}

let nextId = 0;

/** Creates a callable host bound to a protocol executor. */
export function host<
  D extends object, F extends EndpointTypes, X extends object,
  S extends ScopeTypes = CoreScopeTypes<D>,
>(
  executor: Executor<D, F, X, S>,
  options: HostOptions = {},
): Host<D, F, X, S> {
  if (typeof executor?.prepare !== 'function') {
    throw new TypeError('Executor must provide a prepare function');
  }
  if (executor.dispose !== undefined && typeof executor.dispose !== 'function') {
    throw new TypeError('Executor dispose must be a function');
  }
  const settings = Object.freeze({
    ...options, middleware: Object.freeze([...options.middleware ?? []]),
  });
  const registered = new Set<{ middleware: Middleware }>();
  const operations = new Map<Execution<unknown>, Promise<void>>();
  let state: HostState = 'active';
  let disposal: Promise<void>;
  let facade: object;

  function report(source: Diagnostic['source'], cause: unknown, executionId?: string) {
    try {
      Promise.resolve(settings.diagnostics?.({
        severity: 'error',
        source,
        code: `${source}:error`,
        message: diagnosticMessage(cause),
        cause,
        executionId,
      })).catch(() => {});
    } catch {
      // Diagnostics cannot change the outcome of an operation.
    }
  }

  const events = createEvents<HostEvents>((cause) => report('observer', cause));
  const publish = createPublicationQueue();

  function change(current: HostState) {
    const previous = state;
    state = current;
    publish(() => events.emit('state', { previous, current }));
  }

  function dispose() {
    if (disposal) return disposal;
    disposal = Promise.resolve().then(async () => {
      operations.forEach((_, execution) => execution.cancel());
      await Promise.all(operations.values());
      try {
        await executor.dispose?.();
      } finally {
        change('disposed');
        registered.clear();
        events.close();
      }
    });
    change('disposing');
    return disposal;
  }

  function invoke<C extends EndpointTypes>(
    preparation: InvocationPreparation<C>,
    input: C['input'],
    executionOptions: ExecutionOptions = {},
    middleware: readonly Middleware[] = [],
  ): Operation<C> {
    const unavailable = state !== 'active';
    const prepared = 'prepared' in preparation ? preparation.prepared : undefined;
    const chain = [...settings.middleware, ...Array.from(registered, (entry) => entry.middleware),
      ...middleware];
    const id = String(nextId += 1);
    const operation = createExecution<C['output']>(
      id,
      (source, cause) => report(source, cause, id),
      (execution) => publish(() => events.emit(`execution:${execution.state as Outcome}`, execution)),
      prepared?.isProtocolError?.bind(prepared),
    );
    const { execution, context, cleaned } = operation;
    if (state === 'active') {
      operations.set(execution, cleaned);
      cleaned.then(() => operations.delete(execution));
    }
    // The executor's contract determines the extra events and facade properties.
    const result = execution as Operation<C>;
    let abortIfNeeded: (() => void) | undefined;
    try {
      if (!unavailable) {
        abortIfNeeded = attachExecutionControls(executionOptions, execution, context);
      }
      if (state === 'active' && prepared?.extendExecution) {
        const resources = Object.freeze({ signal: context.signal, onCleanup: context.onCleanup });
        const observation = Object.freeze({ result: execution.result });
        extendFacade(execution, prepared.extendExecution(observation, input, resources));
      }
    } catch (cause) {
      queueMicrotask(() => context.fail(cause, 'preparation'));
    }
    Object.freeze(execution);
    publish(() => operation.publishCreated(() => {
      events.emit('execution:created', execution);
      try {
        if (unavailable) {
          const cause = 'failure' in preparation
            ? preparation.failure : new Error('Host is not active');
          context.fail(cause, 'preparation');
        } else {
          abortIfNeeded?.();
        }
      } catch (cause) {
        context.fail(cause, 'preparation');
      }
      if (state !== 'active') execution.cancel();
    }));
    queueMicrotask(() => {
      if (operation.start()) runExecution(preparation, input, chain, execution, context);
    });
    return result;
  }

  function assertActive() {
    if (state !== 'active') throw new Error('Host is not active');
  }

  const root = createScopeContext<D, F, X, S>({
    owner: () => facade, executor, assertActive, invoke,
  });

  facade = Object.defineProperties(root, {
    executor: { value: executor },
    options: { value: settings },
    state: { get: () => state },
    dispose: { value: dispose },
    use: {
      value(middleware: Middleware) {
        if (state !== 'active') throw new Error('Host is not active');
        const entry = { middleware };
        registered.add(entry);
        return () => { registered.delete(entry); };
      },
    },
  });
  extendFacade(facade, events.subscriber);
  extendFacade(facade, executor.extensions);
  // Properties defined above implement the callable public facade.
  return Object.freeze(facade) as unknown as Host<D, F, X, S>;
}
