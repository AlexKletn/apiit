import { createEvents } from '../events/events.js';
import { createPublicationQueue } from '../events/publication-queue.js';
import { createExecutionCleanup } from './execution-cleanup.js';
import { ExecutionError, executionFailure } from './execution-error.js';
const baseEvents = {
    state: true, result: true, completed: true, error: true, cancelled: true,
};
function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((yes, no) => {
        resolve = yes;
        reject = no;
    });
    // The public promise still rejects when observed.
    promise.catch(() => { });
    return { promise, resolve, reject };
}
export function createExecution(id, report, finished, isProtocolError) {
    const result = deferred();
    const completed = deferred();
    const controller = new AbortController();
    const events = createEvents((cause) => report('observer', cause));
    const metadata = new Map();
    const cleanup = createExecutionCleanup((cause) => report('cleanup', cause));
    const dispatch = createPublicationQueue();
    let state = 'pending';
    let error;
    let resolved = false;
    let created = false;
    let earlyCancellation;
    let execution;
    const active = () => state === 'pending' || state === 'running';
    function change(current, beforePublish) {
        const previous = state;
        state = current;
        beforePublish?.();
        events.emit('state', { previous, current });
    }
    function settle(current, failure) {
        error = failure;
        change(current, () => {
            if (current === 'cancelled' || failure?.kind === 'timeout')
                controller.abort(failure?.cause);
        });
        if (failure) {
            if (!resolved)
                result.reject(failure);
            completed.reject(failure);
            if (failure.kind === 'cancelled' && current === 'cancelled') {
                // Only the cancellation transition constructs this kind.
                events.emit('cancelled', failure);
            }
            else
                events.emit('error', failure);
        }
        else {
            completed.resolve();
            events.emit('completed', undefined);
        }
        finished(execution);
        events.close();
        cleanup.start(failure);
    }
    function acceptsProtocolError(failure) {
        try {
            return isProtocolError?.(failure) ?? true;
        }
        catch (cause) {
            report('executor', cause);
            return false;
        }
    }
    function fail(cause, kind) {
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
    function publish(value) {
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
                if (active())
                    settle('cancelled', new ExecutionError('cancelled', id, reason));
            };
            if (created)
                dispatch(transition);
            else
                earlyCancellation ??= transition;
        },
    };
    const context = {
        id,
        signal: controller.signal,
        metadata,
        cancel: execution.cancel,
        fail,
        resolve(value) {
            dispatch(() => {
                if (active() && !resolved)
                    publish(value);
                else
                    report('executor', new Error('Cannot resolve this execution'));
            });
        },
        complete() {
            dispatch(() => {
                if (active() && resolved)
                    settle('completed');
                else if (active()) {
                    const cause = new Error('Execution completed before providing a result');
                    settle('failed', new ExecutionError('internal', id, cause));
                }
                else
                    report('executor', new Error('Cannot complete this execution'));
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
                }
                else if (active()) {
                    events.emit(event, value);
                }
                else
                    report('executor', new Error(`Cannot emit after execution settled: ${String(event)}`));
            });
        },
    };
    return {
        execution,
        context,
        cleaned: cleanup.completed,
        publishCreated(notify) {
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
                if (active())
                    change('running');
            });
            return active();
        },
    };
}
//# sourceMappingURL=execution.js.map