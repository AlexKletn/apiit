import type { HttpRequest, HttpResponse } from '../ports/transport.js';
export type HttpSend = (request: HttpRequest) => Promise<HttpResponse>;
export type HttpMiddleware = (request: HttpRequest, next: HttpSend) => Promise<HttpResponse>;
type ExchangeResult = {
    response: HttpResponse;
} | {
    kind: 'middleware' | 'transport';
    cause: unknown;
};
export declare function sendWithMiddleware(request: HttpRequest, middleware: readonly HttpMiddleware[], send: HttpSend, onCleanup: (handler: () => void | Promise<void>) => void, allowRetry: boolean): Promise<ExchangeResult>;
export {};
