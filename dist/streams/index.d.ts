import type { Execution } from '../core/index.js';
export interface StreamExecution<T> extends Execution<ReadableStream<T>>, AsyncIterable<T> {
}
export interface DuplexExecution<Input, Output> extends StreamExecution<Output> {
    readonly writable: WritableStream<Input>;
}
/** Iterates the same stream delivered as the execution result. */
export declare function iterateStream<T>(result: Promise<ReadableStream<T>>): AsyncGenerator<Awaited<T>, void, unknown>;
