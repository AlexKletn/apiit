import { ExecutionError } from '../../core/index.js';
import type { HttpResponse } from '../ports/transport.js';
export declare class HttpError extends ExecutionError<'protocol'> {
    readonly status: number;
    readonly headers: Headers;
    readonly data: unknown;
    constructor(id: string, status: number, headers: Headers, data: unknown, cause?: unknown);
    static fromResponse(id: string, response: HttpResponse): Promise<HttpError>;
}
/** Narrows an unknown failure to an HTTP status error. */
export declare function isHttpError(error: unknown): error is HttpError;
