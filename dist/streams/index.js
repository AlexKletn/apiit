/** Iterates the same stream delivered as the execution result. */
export async function* iterateStream(result) {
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
    }
    finally {
        try {
            if (!ended)
                await reader.cancel();
        }
        finally {
            reader.releaseLock();
        }
    }
}
//# sourceMappingURL=index.js.map