export function stream() {
    return {
        streaming: true,
        encode(value) {
            if (!(value instanceof ReadableStream))
                throw new TypeError('HTTP stream body must be a ReadableStream');
            return value;
        },
        decode: (response) => response.body ?? new ReadableStream({
            start(controller) { controller.close(); },
        }),
    };
}
//# sourceMappingURL=stream.js.map