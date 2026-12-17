import type { HttpRequest, HttpResponse, HttpTransport } from '../http/ports/transport.js';
/** Creates an HTTP transport backed by a deterministic test handler. */
export declare function mockHttpTransport<Raw>(send: (request: HttpRequest) => HttpResponse<Raw> | Promise<HttpResponse<Raw>>, capabilities?: Partial<HttpTransport['capabilities']>): HttpTransport<Raw>;
