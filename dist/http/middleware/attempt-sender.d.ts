import type { HttpSend } from './http-middleware.js';
export declare function createAttemptSender(send: HttpSend, allowRetry: boolean, signal: AbortSignal, onTransportFailure: (cause: unknown) => void): HttpSend;
