import type { ExecutionError } from './execution-error.js';

/** Releases resources owned by an invocation and receives the failure when one occurred. */
export type ExecutionCleanup = (failure?: ExecutionError) => void | Promise<void>;

export function createExecutionCleanup(report: (cause: unknown) => void) {
  const queued: ExecutionCleanup[] = [];
  let failure: ExecutionError | undefined;
  let started = false;
  let pending = 0;
  let finish!: () => void;
  const completed = new Promise<void>((resolve) => { finish = resolve; });

  async function run(handler: ExecutionCleanup) {
    try {
      await handler(failure);
    } catch (cause) {
      report(cause);
    }
  }

  function done() {
    pending -= 1;
    if (pending === 0) finish();
  }

  function track(handler: ExecutionCleanup) {
    pending += 1;
    run(handler).then(done);
  }

  function add(handler: ExecutionCleanup) {
    if (!started) queued.push(handler);
    else if (pending) track(handler);
    else run(handler);
  }

  function start(error?: ExecutionError) {
    failure = error;
    started = true;
    // Keep disposal pending while synchronous handlers register further cleanup.
    pending = 1;
    queued.splice(0).forEach(track);
    done();
  }

  return { add, start, completed };
}
