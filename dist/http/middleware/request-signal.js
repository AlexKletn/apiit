export function linkRequestSignal(execution, replacement, onCleanup) {
    if (execution === replacement || execution.aborted)
        return execution;
    if (replacement.aborted)
        return replacement;
    const controller = new AbortController();
    const abortExecution = () => controller.abort(execution.reason);
    const abortReplacement = () => controller.abort(replacement.reason);
    execution.addEventListener('abort', abortExecution, { once: true });
    replacement.addEventListener('abort', abortReplacement, { once: true });
    onCleanup(() => {
        execution.removeEventListener('abort', abortExecution);
        replacement.removeEventListener('abort', abortReplacement);
    });
    return controller.signal;
}
//# sourceMappingURL=request-signal.js.map