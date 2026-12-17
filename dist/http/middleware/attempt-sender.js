const idempotentMethods = new Set(['GET', 'HEAD', 'PUT', 'DELETE', 'OPTIONS', 'TRACE']);
export function createAttemptSender(send, allowRetry, signal, onTransportFailure) {
    const sentStreams = new WeakSet();
    let previous;
    let attempted = false;
    let busy = false;
    let previousMethod;
    let duplexAttempt = false;
    return async (request) => {
        if (busy)
            throw new Error('HTTP retry cannot overlap an active attempt');
        const method = request.method.toUpperCase();
        const streaming = request.body instanceof ReadableStream ? request.body : undefined;
        if (attempted) {
            if (duplexAttempt || request.fullDuplex) {
                throw new Error('Full-duplex HTTP exchanges cannot be retried');
            }
            if (!allowRetry && (!idempotentMethods.has(method) || method !== previousMethod)) {
                throw new Error('HTTP retry requires an idempotent method or explicit permission');
            }
            if (streaming && sentStreams.has(streaming)) {
                throw new Error('HTTP retry requires a fresh request body stream');
            }
        }
        busy = true;
        try {
            if (previous?.body?.locked)
                throw new Error('HTTP retry requires releasing the previous response reader');
            await previous?.body?.cancel();
            signal.throwIfAborted();
            request.signal.throwIfAborted();
            previous = undefined;
            attempted = true;
            duplexAttempt = request.fullDuplex === true;
            previousMethod = method;
            if (streaming)
                sentStreams.add(streaming);
            try {
                previous = await send(request);
                return previous;
            }
            catch (cause) {
                onTransportFailure(cause);
                throw cause;
            }
        }
        finally {
            busy = false;
        }
    };
}
//# sourceMappingURL=attempt-sender.js.map