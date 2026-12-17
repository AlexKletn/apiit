import type { HttpDefinition, HttpOptions } from '../executor/http-contract.js';
import type { HttpRequest } from '../ports/transport.js';
export declare function prepareRequest(definition: HttpDefinition, options: HttpOptions): {
    method: string;
    path: string;
    buildUrl: (input: unknown) => string;
    request: (input: unknown, signal: AbortSignal) => HttpRequest;
};
