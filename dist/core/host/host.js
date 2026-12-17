import { attachExecutionControls } from '../execution/execution-controls.js';
import { extendFacade } from '../endpoint/extend-facade.js';
import { createExecution, } from '../execution/execution.js';
import { createEvents } from '../events/events.js';
import { createPublicationQueue } from '../events/publication-queue.js';
import { runExecution } from '../execution/run-execution.js';
import { createScopeContext } from '../scope/create-scope-context.js';
function diagnosticMessage(cause) {
    if (cause instanceof Error)
        return cause.message;
    if (typeof cause === 'string')
        return cause;
    return 'Unhandled execution diagnostic';
}
let nextId = 0;
/** Creates a callable host bound to a protocol executor. */
export function host(executor, options = {}) {
    if (typeof executor?.prepare !== 'function') {
        throw new TypeError('Executor must provide a prepare function');
    }
    if (executor.dispose !== undefined && typeof executor.dispose !== 'function') {
        throw new TypeError('Executor dispose must be a function');
    }
    const settings = Object.freeze({
        ...options, middleware: Object.freeze([...options.middleware ?? []]),
    });
    const registered = new Set();
    const operations = new Map();
    let state = 'active';
    let disposal;
    let facade;
    function report(source, cause, executionId) {
        try {
            Promise.resolve(settings.diagnostics?.({
                severity: 'error',
                source,
                code: `${source}:error`,
                message: diagnosticMessage(cause),
                cause,
                executionId,
            })).catch(() => { });
        }
        catch {
            // Diagnostics cannot change the outcome of an operation.
        }
    }
    const events = createEvents((cause) => report('observer', cause));
    const publish = createPublicationQueue();
    function change(current) {
        const previous = state;
        state = current;
        publish(() => events.emit('state', { previous, current }));
    }
    function dispose() {
        if (disposal)
            return disposal;
        disposal = Promise.resolve().then(async () => {
            operations.forEach((_, execution) => execution.cancel());
            await Promise.all(operations.values());
            try {
                await executor.dispose?.();
            }
            finally {
                change('disposed');
                registered.clear();
                events.close();
            }
        });
        change('disposing');
        return disposal;
    }
    function invoke(preparation, input, executionOptions = {}, middleware = []) {
        const unavailable = state !== 'active';
        const prepared = 'prepared' in preparation ? preparation.prepared : undefined;
        const chain = [...settings.middleware, ...Array.from(registered, (entry) => entry.middleware),
            ...middleware];
        const id = String(nextId += 1);
        const operation = createExecution(id, (source, cause) => report(source, cause, id), (execution) => publish(() => events.emit(`execution:${execution.state}`, execution)), prepared?.isProtocolError?.bind(prepared));
        const { execution, context, cleaned } = operation;
        if (state === 'active') {
            operations.set(execution, cleaned);
            cleaned.then(() => operations.delete(execution));
        }
        // The executor's contract determines the extra events and facade properties.
        const result = execution;
        let abortIfNeeded;
        try {
            if (!unavailable) {
                abortIfNeeded = attachExecutionControls(executionOptions, execution, context);
            }
            if (state === 'active' && prepared?.extendExecution) {
                const resources = Object.freeze({ signal: context.signal, onCleanup: context.onCleanup });
                const observation = Object.freeze({ result: execution.result });
                extendFacade(execution, prepared.extendExecution(observation, input, resources));
            }
        }
        catch (cause) {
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
                }
                else {
                    abortIfNeeded?.();
                }
            }
            catch (cause) {
                context.fail(cause, 'preparation');
            }
            if (state !== 'active')
                execution.cancel();
        }));
        queueMicrotask(() => {
            if (operation.start())
                runExecution(preparation, input, chain, execution, context);
        });
        return result;
    }
    function assertActive() {
        if (state !== 'active')
            throw new Error('Host is not active');
    }
    const root = createScopeContext({
        owner: () => facade, executor, assertActive, invoke,
    });
    facade = Object.defineProperties(root, {
        executor: { value: executor },
        options: { value: settings },
        state: { get: () => state },
        dispose: { value: dispose },
        use: {
            value(middleware) {
                if (state !== 'active')
                    throw new Error('Host is not active');
                const entry = { middleware };
                registered.add(entry);
                return () => { registered.delete(entry); };
            },
        },
    });
    extendFacade(facade, events.subscriber);
    extendFacade(facade, executor.extensions);
    // Properties defined above implement the callable public facade.
    return Object.freeze(facade);
}
//# sourceMappingURL=host.js.map