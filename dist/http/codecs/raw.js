/** Returns the transport's raw response and transfers ownership of its body. */
export function raw() {
    return { rawResponse: true, transfersBody: true, decode: (response) => response.raw };
}
//# sourceMappingURL=raw.js.map