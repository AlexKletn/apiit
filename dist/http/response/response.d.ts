import type { ExecutionContext } from '../../core/index.js';
import type { HttpEvents } from '../executor/http-contract.js';
export declare function trackStream(stream: ReadableStream<unknown>, context: ExecutionContext<unknown, HttpEvents>, complete?: () => void): ReadableStream<any>;
