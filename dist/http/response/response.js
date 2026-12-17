export function trackStream(stream, context, complete = context.complete) {
    const reader = stream.getReader();
    let closed = false;
    const release = () => {
        if (!closed) {
            closed = true;
            reader.releaseLock();
        }
    };
    return new ReadableStream({
        start(controller) {
            context.onCleanup(async (failure) => {
                if (closed)
                    return;
                if (failure)
                    controller.error(failure.cause);
                try {
                    await reader.cancel(failure?.cause);
                }
                finally {
                    release();
                }
            });
        },
        async pull(controller) {
            try {
                const chunk = await reader.read();
                if (chunk.done) {
                    release();
                    if (context.signal.aborted)
                        controller.error(context.signal.reason);
                    else {
                        controller.close();
                        complete();
                    }
                }
                else
                    controller.enqueue(chunk.value);
            }
            catch (cause) {
                release();
                controller.error(cause);
                if (!context.signal.aborted)
                    context.fail(cause, 'decoding');
            }
        },
        cancel(reason) {
            context.cancel(reason);
        },
    }, { highWaterMark: 0 });
}
//# sourceMappingURL=response.js.map