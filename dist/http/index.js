import { fetchTransport } from './adapters/fetch/index.js';
import { createHttpExecutor, } from './executor/index.js';
export function http(options = {}) {
    return createHttpExecutor(options, options.transport ?? fetchTransport());
}
export * from './codecs/index.js';
export * from './ports/index.js';
export * from './request/index.js';
export * from './response/index.js';
export * from './middleware/index.js';
//# sourceMappingURL=index.js.map