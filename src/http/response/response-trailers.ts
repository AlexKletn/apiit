import type { ExecutionExtensionContext } from '../../core/index.js';

export function createResponseTrailers(resources: ExecutionExtensionContext) {
  let publish!: (headers: Headers) => void;
  let reject!: (cause: unknown) => void;
  const trailers = new Promise<Headers>((resolve, rejectPromise) => {
    publish = resolve;
    reject = rejectPromise;
  });
  trailers.catch(() => {});
  resources.onCleanup((failure) => {
    if (failure) reject(failure);
  });
  return { trailers, publish };
}
