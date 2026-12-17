import type { ExecutionContext } from '../../core/index.js';
import type { HttpDefinition, HttpEvents } from '../executor/http-contract.js';
import type { HttpResponse, HttpTransport } from '../ports/transport.js';
export declare function prepareResponse(definition: HttpDefinition, method: string, capabilities: HttpTransport['capabilities']): {
    receive: (response: HttpResponse, context: ExecutionContext<unknown, HttpEvents>, publishTrailers?: ((headers: Headers) => void) | undefined) => Promise<void>;
    streaming: boolean | undefined;
};
