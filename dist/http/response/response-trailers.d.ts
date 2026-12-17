import type { ExecutionExtensionContext } from '../../core/index.js';
export declare function createResponseTrailers(resources: ExecutionExtensionContext): {
    trailers: Promise<Headers>;
    publish: (headers: Headers) => void;
};
