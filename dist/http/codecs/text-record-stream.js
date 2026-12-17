function stripCarriageReturn(line) {
    return line.endsWith('\r') ? line.slice(0, -1) : line;
}
export function textRecordStream(source, options) {
    const { delimiter, flushLastLine, checkLength, parse, } = options;
    const reader = source.getReader();
    const decoder = new TextDecoder();
    let pending = '';
    let finished = false;
    let stopped = false;
    function takeRecord() {
        const match = delimiter.exec(pending);
        if (!match) {
            const line = stripCarriageReturn(pending);
            checkLength(line.length);
            if (!finished || !pending.length)
                return undefined;
            const canFlush = flushLastLine || pending.endsWith('\r');
            pending = '';
            return canFlush ? line : undefined;
        }
        const line = pending.slice(0, match.index);
        pending = pending.slice(match.index + match[0].length);
        checkLength(line.length);
        return line;
    }
    async function readMore() {
        const chunk = await reader.read();
        if (stopped)
            return;
        if (chunk.done) {
            finished = true;
            reader.releaseLock();
            pending += decoder.decode();
        }
        else
            pending += decoder.decode(chunk.value, { stream: true });
    }
    async function cancel(reason) {
        if (stopped)
            return;
        stopped = true;
        pending = '';
        if (finished)
            return;
        try {
            await reader.cancel(reason);
        }
        finally {
            reader.releaseLock();
        }
    }
    return new ReadableStream({
        async pull(controller) {
            try {
                while (!stopped) {
                    const record = takeRecord();
                    const decoded = record === undefined ? undefined : parse(record);
                    if (decoded) {
                        controller.enqueue(decoded.value);
                        return;
                    }
                    if (record === undefined) {
                        if (finished) {
                            controller.close();
                            return;
                        }
                        // One read at a time keeps the source aligned with consumer demand.
                        // eslint-disable-next-line no-await-in-loop
                        await readMore();
                    }
                }
            }
            catch (cause) {
                if (stopped)
                    return;
                await cancel(cause).catch(() => {
                    // Preserve the decoding error when aborting an already-failed source.
                });
                controller.error(cause);
            }
        },
        cancel,
    }, { highWaterMark: 0 });
}
//# sourceMappingURL=text-record-stream.js.map