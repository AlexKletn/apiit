export function empty() {
    return {
        async decode(response) { await response.body?.cancel(); },
    };
}
//# sourceMappingURL=empty.js.map