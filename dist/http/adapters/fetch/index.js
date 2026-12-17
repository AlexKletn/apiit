function supportsStreamingUpload() {
    if (typeof Request === 'undefined' || typeof ReadableStream === 'undefined')
        return false;
    const body = new ReadableStream({
        start(controller) { controller.close(); },
    });
    try {
        const options = { method: 'POST', body, duplex: 'half' };
        const request = new Request('https://apiit.invalid/', options);
        // Some platforms accept a stream as input but coerce it to text.
        return request.body === body;
    }
    catch {
        return false;
    }
}
/** Uses the platform Fetch API, with half-duplex streaming uploads. */
export function fetchTransport(fetcher = (input, init) => globalThis.fetch(input, init)) {
    const requestStreaming = supportsStreamingUpload();
    return {
        capabilities: {
            requestStreaming,
            responseStreaming: typeof Response !== 'undefined' && 'body' in Response.prototype,
            fullDuplex: false,
            uploadProgress: false,
            trailers: false,
        },
        async send(request) {
            const { url, body, ...init } = request;
            const streaming = typeof ReadableStream !== 'undefined' && body instanceof ReadableStream;
            if (streaming && !requestStreaming)
                throw new TypeError('Fetch does not support streaming requests');
            const response = await fetcher(url, {
                ...init,
                body,
                ...(streaming && { duplex: 'half' }),
            });
            return {
                status: response.status,
                headers: response.headers,
                body: response.body,
                raw: response,
            };
        },
    };
}
//# sourceMappingURL=index.js.map