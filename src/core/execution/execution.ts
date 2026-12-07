import { createEvents, Subscriber } from '../events/events.js';
import { createPublicationQueue } from '../events/publication-queue.js';
import { createExecutionCleanup, ExecutionCleanup } from './execution-cleanup.js';
import { ExecutionError, ExecutionErrorKind, executionFailure } from './execution-error.js';

/** The current stage of an invocation, from pending through a terminal outcome. */
export type ExecutionState = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

/** Lifecycle event payloads shared by all executions. */
export interface ExecutionEvents<T, Failure extends ExecutionError = ExecutionError> {
  state: { previous: ExecutionState; current: ExecutionState };
  result: T;
  completed: undefined;
  error: Failure;
  cancelled: ExecutionError<'cancelled'>;
}

type LifecycleEvent = keyof ExecutionEvents<unknown>;
type ProtocolEvent<K> = K extends LifecycleEvent ? never : K;

type ExecutionEventMap<T, Events extends object, Failure extends ExecutionError> =
  ExecutionEvents<T, Failure>
  & Omit<Events, LifecycleEvent>;

/** Cancellation and timeout settings for an individual invocation. */
export interface ExecutionOptions {
  readonly signal?: AbortSignal;
  /** Maximum execution duration in milliseconds. */
  readonly timeout?: number;
}

/** An awaitable invocation that exposes result availability, full completion, and cancellation. */
export interface Execution<
  T,
  Events extends object = Record<never, never>,
  Failure extends ExecutionError = ExecutionError,
> extends PromiseLike<T>, Subscriber<ExecutionEventMap<T, Events, Failure>> {
  readonly id: string;
  readonly state: ExecutionState;
  readonly signal: AbortSignal;
  readonly result: Promise<T>;
  readonly completed: Promise<void>;
  readonly error?: Failure | ExecutionError<'cancelled'>;
  cancel(reason?: unknown): void;
}

/** Lets an executor settle an invocation, emit events, and register cleanup. */
export interface ExecutionContext<T, Events extends object = Record<never, never>> {
  readonly id: string;
  readonly signal: AbortSignal;
  readonly metadata: Map<PropertyKey, unknown>;
  cancel(reason?: unknown): void;
  resolve(value: T): void;
  complete(): void;
  succeed(value: T): void;
  fail(error: unknown, kind?: Exclude<ExecutionErrorKind, 'cancelled'>): void;
  onCleanup(handler: ExecutionCleanup): void;
  emit<K extends keyof Events>(event: K & ProtocolEvent<K>, value: Events[K]): void;
}

const baseEvents: Record<keyof ExecutionEvents<unknown>, true> = {
  state: true, result: true, completed: true, error: true, cancelled: true,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (cause: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  // The public promise still rejects when observed.
  promise.catch(() => {});
  return { promise, resolve, reject };
}

export function createExecution<T>(
  id: string,
  report: (source: 'observer' | 'cleanup' | 'executor', cause: unknown) => void,
  finished: (execution: Execution<T>) => void,
  isProtocolError?: (error: ExecutionError) => boolean,
) {
  const result = deferred<T>();
  const completed = deferred<void>();
  const controller = new AbortController();
  const events = createEvents<ExecutionEvents<T>>((cause) => report('observer', cause));
  const metadata = new Map<PropertyKey, unknown>();
  const cleanup = createExecutionCleanup((cause) => report('cleanup', cause));
  const dispatch = createPublicationQueue();
  let state: ExecutionState = 'pending';
  let error: ExecutionError | undefined;
  let resolved = false;
  let created = false;
  let earlyCancellation: (() => void) | undefined;
  let execution: Execution<T>;
  const active = () => state === 'pending' || state === 'running';

  function change(current: ExecutionState, beforePublish?: () => void) {
    const previous = state;
    state = current;
    beforePublish?.();
    events.emit('state', { previous, current });
  }

  function settle(current: 'completed' | 'failed' | 'cancelled', failure?: ExecutionError) {
    error = failure;
    change(current, () => {
      if (current === 'cancelled' || failure?.kind === 'timeout') controller.abort(failure?.cause);
    });
    if (failure) {
      if (!resolved) result.reject(failure);
      completed.reject(failure);
      if (failure.kind === 'cancelled' && current === 'cancelled') {
        // Only the cancellation transition constructs this kind.
        events.emit('cancelled', failure as ExecutionError<'cancelled'>);
      } else events.emit('error', failure);
    } else {
      completed.resolve();
      events.emit('completed', undefined);
    }
    finished(execution);
    events.close();
    cleanup.start(failure);
  }

  function acceptsProtocolError(failure: ExecutionError) {
    try {
      return isProtocolError?.(failure) ?? true;
    } catch (cause) {
      report('executor', cause);
      return false;
    }
  }

  function fail(cause: unknown, kind?: Exclude<ExecutionErrorKind, 'cancelled'>) {
    dispatch(() => {
      if (!active()) {
        report('executor', cause);
        return;
      }
      let failure = executionFailure(id, cause, kind);
      if (failure.kind === 'protocol' && !acceptsProtocolError(failure)) {
        failure = executionFailure(id, failure, 'internal');
      }
      settle('failed', failure);
    });
  }

  function publish(value: T) {
    resolved = true;
    result.resolve(value);
    events.emit('result', value);
  }

  execution = {
    ...events.subscriber,
    id,
    get state() { return state; },
    get error() { return error; },
    signal: controller.signal,
    result: result.promise,
    completed: completed.promise,
    then: result.promise.then.bind(result.promise),
    cancel(reason) {
      const transition = () => {
        if (active()) settle('cancelled', new ExecutionError('cancelled', id, reason));
      };
      if (created) dispatch(transition);
      else earlyCancellation ??= transition;
    },
  };

  const context: ExecutionContext<T> = {
    id,
    signal: controller.signal,
    metadata,
    cancel: execution.cancel,
    fail,
    resolve(value) {
      dispatch(() => {
        if (active() && !resolved) publish(value);
        else report('executor', new Error('Cannot resolve this execution'));
      });
    },
    complete() {
      dispatch(() => {
        if (active() && resolved) settle('completed');
        else if (active()) {
          const cause = new Error('Execution completed before providing a result');
          settle('failed', new ExecutionError('internal', id, cause));
        } else report('executor', new Error('Cannot complete this execution'));
      });
    },
    succeed(value) {
      dispatch(() => {
        if (!active() || resolved) {
          report('executor', new Error('Cannot succeed this execution'));
          return;
        }
        publish(value);
        settle('completed');
      });
    },
    onCleanup: cleanup.add,
    emit(event, value) {
      dispatch(() => {
        if (Object.prototype.hasOwnProperty.call(baseEvents, event)) {
          report('executor', new Error(`Reserved execution event: ${String(event)}`));
        } else if (active()) {
          events.emit(event, value);
        } else report('executor', new Error(`Cannot emit after execution settled: ${String(event)}`));
      });
    },
  };

  return {
    execution,
    context,
    cleaned: cleanup.completed,
    publishCreated(notify: () => void) {
      dispatch(() => {
        created = true;
        // A nested Host invocation may be cancelled before its creation event is published.
        if (earlyCancellation) {
          dispatch(earlyCancellation);
          earlyCancellation = undefined;
        }
        notify();
      });
    },
    start() {
      dispatch(() => {
        if (active()) change('running');
      });
      return active();
    },
  };
}
