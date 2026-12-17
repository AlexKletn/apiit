import type { Executor } from '../core/index.js';
import { HttpDefinition, HttpOptions, HttpTypes } from './executor/index.js';
import type { HttpScopeTypes } from './scope/http-scope.js';
import type { HttpTransport } from './ports/index.js';
type HttpExecutor<Raw = unknown> = Executor<HttpDefinition, HttpTypes<Raw>, Record<never, never>, HttpScopeTypes>;
/** Creates an HTTP executor, using Fetch when no transport is supplied. */
export declare function http(options?: HttpOptions<Response> & {
    transport?: undefined;
    middleware?: undefined;
}): HttpExecutor<Response>;
export declare function http<Raw>(options: HttpOptions<Raw> & {
    transport: HttpTransport<Raw>;
    middleware?: undefined;
}): HttpExecutor<Raw>;
export declare function http(options: HttpOptions): HttpExecutor;
export * from './codecs/index.js';
export type { ExplicitHttpDefinition, HttpDefinition, HttpEndpoint, HttpEvents, HttpOptions, HttpTypes, } from './executor/index.js';
export * from './ports/index.js';
export * from './request/index.js';
export * from './response/index.js';
export * from './middleware/index.js';
export type { HttpScopeOptions, HttpScopeTypes } from './scope/http-scope.js';
