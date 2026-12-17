const maxTimeoutMs = 2147483647;
function subscribeToAbort(signal, execution, context) {
    if (typeof signal?.addEventListener !== 'function'
        || typeof signal.removeEventListener !== 'function'
        || typeof signal.aborted !== 'boolean') {
        throw new TypeError('Execution signal must be an AbortSignal');
    }
    const abort = () => execution.cancel(signal.reason);
    context.onCleanup(() => signal.removeEventListener('abort', abort));
    signal.addEventListener('abort', abort, { once: true });
    return () => {
        if (signal.aborted)
            abort();
    };
}
export function attachExecutionControls(options, execution, context) {
    const { signal, timeout: timeoutMs } = options;
    if (timeoutMs !== undefined) {
        if (!Number.isFinite(timeoutMs) || timeoutMs < 0 || timeoutMs > maxTimeoutMs) {
            throw new RangeError(`Timeout must be between 0 and ${maxTimeoutMs} milliseconds`);
        }
        const timer = setTimeout(() => {
            context.fail(new Error('Execution timed out'), 'timeout');
        }, timeoutMs);
        context.onCleanup(() => clearTimeout(timer));
    }
    return signal === undefined ? undefined : subscribeToAbort(signal, execution, context);
}
//# sourceMappingURL=execution-controls.js.map