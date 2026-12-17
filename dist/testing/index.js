/** Creates an HTTP transport backed by a deterministic test handler. */
export function mockHttpTransport(send, capabilities = {}) {
    return {
        capabilities: {
            requestStreaming: true,
            responseStreaming: true,
            fullDuplex: false,
            uploadProgress: false,
            trailers: false,
            ...capabilities,
        },
        async send(request) { return send(request); },
    };
}
//# sourceMappingURL=index.js.map