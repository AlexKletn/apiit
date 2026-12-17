import { Subscriber } from '../events/events.js';
import { ExecutionCleanup } from './execution-cleanup.js';
import { ExecutionError, ExecutionErrorKind } from './execution-error.js';
export type ExecutionState = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
export interface ExecutionEvents<T, Failure extends ExecutionError = ExecutionError> {
    state: {
        previous: ExecutionState;
        current: ExecutionState;
    };
    result: T;
    completed: undefined;
    error: Failure;
    cancelled: ExecutionError<'cancelled'>;
}
type LifecycleEvent = keyof ExecutionEvents<unknown>;
type ProtocolEvent<K> = K extends LifecycleEvent ? never : K;
type ExecutionEventMap<T, Events extends object, Failure extends ExecutionError> = ExecutionEvents<T, Failure> & Omit<Events, LifecycleEvent>;
export interface ExecutionOptions {
    readonly signal?: AbortSignal;
    /** Maximum execution duration in milliseconds. */
    readonly timeout?: number;
}
export interface Execution<T, Events extends object = Record<never, never>, Failure extends ExecutionError = ExecutionError> extends PromiseLike<T>, Subscriber<ExecutionEventMap<T, Events, Failure>> {
    readonly id: string;
    readonly state: ExecutionState;
    readonly signal: AbortSignal;
    readonly result: Promise<T>;
    readonly completed: Promise<void>;
    readonly error?: Failure | ExecutionError<'cancelled'>;
    cancel(reason?: unknown): void;
}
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
export declare function createExecution<T>(id: string, report: (source: 'observer' | 'cleanup' | 'executor', cause: unknown) => void, finished: (execution: Execution<T>) => void, isProtocolError?: (error: ExecutionError) => boolean): {
    execution: Execution<T, Record<never, never>, ExecutionError<ExecutionErrorKind>>;
    context: ExecutionContext<T, Record<never, never>>;
    cleaned: Promise<void>;
    publishCreated(notify: () => void): void;
    start(): boolean;
};
export {};
