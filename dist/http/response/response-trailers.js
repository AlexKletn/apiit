export function createResponseTrailers(resources) {
    let publish;
    let reject;
    const trailers = new Promise((resolve, rejectPromise) => {
        publish = resolve;
        reject = rejectPromise;
    });
    trailers.catch(() => { });
    resources.onCleanup((failure) => {
        if (failure)
            reject(failure);
    });
    return { trailers, publish };
}
//# sourceMappingURL=response-trailers.js.map