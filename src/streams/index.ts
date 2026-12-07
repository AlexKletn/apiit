import type { Execution } from '../core/index.js';

export interface StreamExecution<T> extends Execution<ReadableStream<T>>, AsyncIterable<T> {}

export interface DuplexExecution<Input, Output> extends StreamExecution<Output> {
  readonly writable: WritableStream<Input>;
}

/** Iterates the same stream delivered as the execution result. */
export async function* iterateStream<T>(
  result: Promise<ReadableStream<T>>,
): AsyncGenerator<Awaited<T>, void, unknown> {
  const reader = (await result).getReader();
  let ended = false;
  try {
    let next = await reader.read();
    while (!next.done) {
      yield next.value;
      // Reads must follow consumer demand and keep the stream single-reader.
      // eslint-disable-next-line no-await-in-loop
      next = await reader.read();
    }
    ended = true;
  } finally {
    try {
      if (!ended) await reader.cancel();
    } finally {
      reader.releaseLock();
    }
  }
}
