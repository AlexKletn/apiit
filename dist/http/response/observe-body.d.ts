import type { ExecutionContext } from '../../core/index.js';
import type { HttpEvents } from '../executor/http-contract.js';
import type { HttpResponse } from '../ports/transport.js';
export declare function observeBody(response: HttpResponse, context: ExecutionContext<unknown, HttpEvents>): HttpResponse;
